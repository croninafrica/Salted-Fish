-- =========================================================================
-- 咸鱼提货网站 - 超高安全性数据库初始化脚本 (防刷、防漏、原子防并发双花)
-- =========================================================================
-- 部署指南：
-- 请在您的 Supabase 后台 -> SQL Editor 中，点击 "New Query"，贴入以下全部内容，然后点击 "Run"。

-- 1. 创建提货卡密表
CREATE TABLE IF NOT EXISTS public.delivery_cards (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,                         -- 商品名称（例如：Netflix 1个月会员）
    code TEXT NOT NULL UNIQUE,                  -- 唯一提取码（高熵随机码）
    content TEXT NOT NULL,                      -- 提货内容（卡密、下载链接、兑换码等安全数据）
    status TEXT DEFAULT 'unused' CHECK (status IN ('unused', 'used')), -- 状态：unused（未提取）, used（已提取）
    created_at TIMESTAMPTZ DEFAULT NOW(),
    used_at TIMESTAMPTZ,                        -- 提取时间
    remarks TEXT,                               -- 管理员备注（不对公开端用户展示）
    xianyu_order_no TEXT,                       -- 咸鱼单号
    plati_order_no TEXT                         -- plati单号
);

-- Migration safety for databases that already had an older delivery_cards table.
-- CREATE TABLE IF NOT EXISTS does not add columns to an existing table.
ALTER TABLE public.delivery_cards ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.delivery_cards ADD COLUMN IF NOT EXISTS code TEXT;
ALTER TABLE public.delivery_cards ADD COLUMN IF NOT EXISTS content TEXT;
ALTER TABLE public.delivery_cards ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'unused';
ALTER TABLE public.delivery_cards ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.delivery_cards ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ;
ALTER TABLE public.delivery_cards ADD COLUMN IF NOT EXISTS remarks TEXT;
ALTER TABLE public.delivery_cards ADD COLUMN IF NOT EXISTS xianyu_order_no TEXT;
ALTER TABLE public.delivery_cards ADD COLUMN IF NOT EXISTS plati_order_no TEXT;

-- 创建高效率索引：防止在高负载查询下，因全表扫描消耗过多数据库 CPU 资源导致拒绝服务 (DoS)
CREATE INDEX IF NOT EXISTS idx_delivery_cards_code ON public.delivery_cards(code);

-- 2. 启用行级安全策略 (Row Level Security - RLS)
ALTER TABLE public.delivery_cards ENABLE ROW LEVEL SECURITY;

-- =========================================================================
-- 🔒 核心防御策略：阻断匿名公开权限，仅允许认证管理员访问表
-- =========================================================================

-- 2.1 阻断所有匿名公开角色 (anon) 的直接访问权限
-- 匿名用户在前端运行 `supabase.from('delivery_cards').select('*')` 会直接遭到拒绝！
-- 这样黑客即使在控制台拿到您的 anon_key，也绝对无法拖走您的卡密库或恶意篡改、删除数据！
DROP POLICY IF EXISTS "Block anonymous direct access to cards" ON public.delivery_cards;
CREATE POLICY "Block anonymous direct access to cards" ON public.delivery_cards
    FOR ALL TO anon USING (false);

-- 2.2 Business data access is routed through encrypted SECURITY DEFINER RPCs below.
-- Direct table access stays blocked so captured requests cannot replay plain PostgREST CRUD calls.
DROP POLICY IF EXISTS "Allow authenticated admins full access" ON public.delivery_cards;
DROP POLICY IF EXISTS "Block authenticated direct table access" ON public.delivery_cards;
CREATE POLICY "Block authenticated direct table access" ON public.delivery_cards
    FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- =========================================================================
-- 🔒 核心发货策略：高并发原子性防并发提货函数 (SECURITY DEFINER)
-- =========================================================================
-- 普通买家虽然没有表的读写权限，但可以通过调用这个受保护的函数进行提货。
-- 函数使用 `SECURITY DEFINER` 运行，即以数据库创建者的最高权限运行，绕过 RLS 策略。
CREATE OR REPLACE FUNCTION public.redeem_card(card_code TEXT)
RETURNS TABLE (
    id UUID,
    name TEXT,
    content TEXT,
    status TEXT,
    used_at TIMESTAMPTZ
) AS $$
DECLARE
    target_card RECORD;
BEGIN
    -- 1. 锁行查询指定提取码的卡密
    -- 🔒 【重大安全升级】通过 FOR UPDATE 对该行卡密加锁（排他锁），确保在事务完成前其他并发请求无法读取和修改它。
    -- 🔒 这能彻底解决黑客使用多线程高并发瞬时调用“抢卡密”时的“双花/双重提取”漏洞！
    SELECT * INTO target_card 
    FROM public.delivery_cards 
    WHERE code = card_code 
    FOR UPDATE;
    
    -- 2. 如果不存在，抛出异常 'invalid_code'
    IF target_card IS NULL THEN
        RAISE EXCEPTION 'invalid_code';
    END IF;
    
    -- 3. 如果卡密状态为 'unused'（未提取），原子性更新为 'used' 并记录提取时间
    IF target_card.status = 'unused' THEN
        UPDATE public.delivery_cards
        SET status = 'used', used_at = NOW()
        WHERE public.delivery_cards.id = target_card.id;
        
        RETURN QUERY
        SELECT target_card.id, target_card.name, target_card.content, 'used'::TEXT, NOW();
    ELSE
        -- 4. 如果已经被提取，依然可以安全返回其历史提取的内容（允许客户重新刷新查看自己的卡密，提升体验）
        RETURN QUERY
        SELECT target_card.id, target_card.name, target_card.content, target_card.status, target_card.used_at;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =========================================================================
-- Encrypted transport RPC layer
-- =========================================================================
-- Configure the same secret in Supabase SQL Editor before using these RPCs:
-- ALTER DATABASE postgres SET app.payload_crypto_secret = 'replace-with-a-long-random-secret';
-- Then set VITE_PAYLOAD_CRYPTO_SECRET in the frontend .env to the same value.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.get_payload_crypto_secret()
RETURNS TEXT AS $$
DECLARE
    secret TEXT;
BEGIN
    secret := current_setting('app.payload_crypto_secret', true);

    IF secret IS NULL OR length(secret) < 16 THEN
        RAISE EXCEPTION 'missing_payload_crypto_secret';
    END IF;

    RETURN secret;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions;

CREATE OR REPLACE FUNCTION public.encrypt_secure_payload(payload JSONB)
RETURNS JSONB AS $$
DECLARE
    secret TEXT;
    response_iv BYTEA;
    ciphertext BYTEA;
BEGIN
    secret := public.get_payload_crypto_secret();
    response_iv := extensions.gen_random_bytes(16);
    ciphertext := extensions.encrypt_iv(
        convert_to(payload::TEXT, 'UTF8'),
        extensions.digest(secret, 'sha256'),
        response_iv,
        'aes-cbc/pad:pkcs'
    );

    RETURN jsonb_build_object(
        'encrypted_payload', encode(ciphertext, 'base64'),
        'iv', encode(response_iv, 'base64')
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

CREATE OR REPLACE FUNCTION public.decrypt_secure_payload(encrypted_payload TEXT, iv TEXT)
RETURNS JSONB AS $$
DECLARE
    secret TEXT;
    plaintext TEXT;
BEGIN
    IF encrypted_payload IS NULL OR iv IS NULL THEN
        RAISE EXCEPTION 'missing_encrypted_payload';
    END IF;

    secret := public.get_payload_crypto_secret();
    plaintext := convert_from(
        extensions.decrypt_iv(
            decode(regexp_replace(encrypted_payload, '\s', '', 'g'), 'base64'),
            extensions.digest(secret, 'sha256'),
            decode(regexp_replace(iv, '\s', '', 'g'), 'base64'),
            'aes-cbc/pad:pkcs'
        ),
        'UTF8'
    );

    RETURN plaintext::JSONB;
EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'invalid_encrypted_payload';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

CREATE OR REPLACE FUNCTION public.redeem_card_encrypted(encrypted_payload TEXT, iv TEXT)
RETURNS JSONB AS $$
DECLARE
    request_payload JSONB;
    target_code TEXT;
    target_card RECORD;
    redeemed_at TIMESTAMPTZ;
    response_payload JSONB;
BEGIN
    request_payload := public.decrypt_secure_payload(encrypted_payload, iv);
    target_code := btrim(COALESCE(request_payload->>'card_code', ''));

    IF target_code = '' THEN
        RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', 'invalid_code'));
    END IF;

    SELECT * INTO target_card
    FROM public.delivery_cards
    WHERE code = target_code
    FOR UPDATE;

    IF target_card IS NULL THEN
        RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', 'invalid_code'));
    END IF;

    IF target_card.status = 'unused' THEN
        redeemed_at := NOW();

        UPDATE public.delivery_cards
        SET status = 'used', used_at = redeemed_at
        WHERE public.delivery_cards.id = target_card.id;

        response_payload := jsonb_build_object(
            'ok', true,
            'data', jsonb_build_object(
                'id', target_card.id,
                'name', target_card.name,
                'content', target_card.content,
                'status', 'used',
                'used_at', redeemed_at
            )
        );
    ELSE
        response_payload := jsonb_build_object(
            'ok', true,
            'data', jsonb_build_object(
                'id', target_card.id,
                'name', target_card.name,
                'content', target_card.content,
                'status', target_card.status,
                'used_at', target_card.used_at
            )
        );
    END IF;

    RETURN public.encrypt_secure_payload(response_payload);
EXCEPTION WHEN OTHERS THEN
    RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', SQLERRM));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

CREATE OR REPLACE FUNCTION public.admin_cards_encrypted(encrypted_payload TEXT, iv TEXT)
RETURNS JSONB AS $$
DECLARE
    request_payload JSONB;
    action_name TEXT;
    total_count BIGINT := 0;
    unused_count BIGINT := 0;
    used_count BIGINT := 0;
    products_json JSONB := '[]'::JSONB;
    cards_json JSONB := '[]'::JSONB;
    page_num INTEGER := 1;
    page_size_num INTEGER := 10;
    status_filter TEXT := 'all';
    search_query TEXT := '';
    affected_rows INTEGER := 0;
BEGIN
    IF COALESCE(auth.role(), '') <> 'authenticated' THEN
        RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', 'unauthorized'));
    END IF;

    request_payload := public.decrypt_secure_payload(encrypted_payload, iv);
    action_name := COALESCE(request_payload->>'action', '');

    IF action_name = 'stats' THEN
        SELECT
            COUNT(*),
            COUNT(*) FILTER (WHERE status = 'unused'),
            COUNT(*) FILTER (WHERE status = 'used')
        INTO total_count, unused_count, used_count
        FROM public.delivery_cards;

        SELECT COALESCE(jsonb_agg(product_names.name), '[]'::JSONB)
        INTO products_json
        FROM (
            SELECT DISTINCT name
            FROM public.delivery_cards
            WHERE name IS NOT NULL AND btrim(name) <> ''
            ORDER BY name
        ) product_names;

        RETURN public.encrypt_secure_payload(jsonb_build_object(
            'ok', true,
            'data', jsonb_build_object(
                'total', total_count,
                'unused', unused_count,
                'used', used_count,
                'redeemRate', CASE WHEN total_count > 0 THEN ROUND((used_count::NUMERIC / total_count::NUMERIC) * 100)::INTEGER ELSE 0 END,
                'products', products_json
            )
        ));
    END IF;

    IF action_name = 'list' THEN
        page_num := GREATEST(COALESCE((NULLIF(request_payload->>'page', ''))::INTEGER, 1), 1);
        page_size_num := LEAST(GREATEST(COALESCE((NULLIF(request_payload->>'page_size', ''))::INTEGER, 10), 1), 100);
        status_filter := COALESCE(NULLIF(request_payload->>'status_filter', ''), 'all');
        search_query := btrim(COALESCE(request_payload->>'search_query', ''));

        SELECT COUNT(*)
        INTO total_count
        FROM public.delivery_cards card
        WHERE (status_filter = 'all' OR card.status = status_filter)
          AND (
              search_query = ''
              OR card.name ILIKE '%' || search_query || '%'
              OR card.code ILIKE '%' || search_query || '%'
              OR card.content ILIKE '%' || search_query || '%'
              OR COALESCE(card.remarks, '') ILIKE '%' || search_query || '%'
              OR COALESCE(card.xianyu_order_no, '') ILIKE '%' || search_query || '%'
              OR COALESCE(card.plati_order_no, '') ILIKE '%' || search_query || '%'
          );

        SELECT COALESCE(jsonb_agg(to_jsonb(page_rows)), '[]'::JSONB)
        INTO cards_json
        FROM (
            SELECT card.id, card.name, card.code, card.content, card.status, card.created_at, card.used_at, card.remarks, card.xianyu_order_no, card.plati_order_no
            FROM public.delivery_cards card
            WHERE (status_filter = 'all' OR card.status = status_filter)
              AND (
                  search_query = ''
                  OR card.name ILIKE '%' || search_query || '%'
                  OR card.code ILIKE '%' || search_query || '%'
                  OR card.content ILIKE '%' || search_query || '%'
                  OR COALESCE(card.remarks, '') ILIKE '%' || search_query || '%'
                  OR COALESCE(card.xianyu_order_no, '') ILIKE '%' || search_query || '%'
                  OR COALESCE(card.plati_order_no, '') ILIKE '%' || search_query || '%'
              )
            ORDER BY card.created_at DESC
            OFFSET ((page_num - 1) * page_size_num)
            LIMIT page_size_num
        ) page_rows;

        RETURN public.encrypt_secure_payload(jsonb_build_object(
            'ok', true,
            'data', jsonb_build_object('cards', cards_json, 'totalCount', total_count)
        ));
    END IF;

    IF action_name = 'insert_single' THEN
        IF COALESCE(btrim(request_payload #>> '{card,name}'), '') = ''
           OR COALESCE(btrim(request_payload #>> '{card,code}'), '') = ''
           OR COALESCE(btrim(request_payload #>> '{card,content}'), '') = '' THEN
            RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', 'missing_card_fields'));
        END IF;

        INSERT INTO public.delivery_cards (name, code, content, status, remarks, xianyu_order_no, plati_order_no)
        VALUES (
            btrim(request_payload #>> '{card,name}'),
            btrim(request_payload #>> '{card,code}'),
            btrim(request_payload #>> '{card,content}'),
            'unused',
            NULLIF(btrim(COALESCE(request_payload #>> '{card,remarks}', '')), ''),
            NULLIF(btrim(COALESCE(request_payload #>> '{card,xianyu_order_no}', '')), ''),
            NULLIF(btrim(COALESCE(request_payload #>> '{card,plati_order_no}', '')), '')
        );

        RETURN public.encrypt_secure_payload(jsonb_build_object(
            'ok', true,
            'data', jsonb_build_object('inserted', true)
        ));
    END IF;

    IF action_name = 'insert_batch' THEN
        IF COALESCE(jsonb_typeof(request_payload->'cards'), '') <> 'array' THEN
            RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', 'empty_batch'));
        END IF;

        IF jsonb_array_length(request_payload->'cards') = 0 THEN
            RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', 'empty_batch'));
        END IF;

        INSERT INTO public.delivery_cards (name, code, content, status, remarks)
        SELECT
            btrim(card_item->>'name'),
            btrim(card_item->>'code'),
            btrim(card_item->>'content'),
            'unused',
            NULLIF(btrim(COALESCE(card_item->>'remarks', '')), '')
        FROM jsonb_array_elements(request_payload->'cards') card_item
        WHERE COALESCE(btrim(card_item->>'name'), '') <> ''
          AND COALESCE(btrim(card_item->>'code'), '') <> ''
          AND COALESCE(btrim(card_item->>'content'), '') <> '';

        GET DIAGNOSTICS affected_rows = ROW_COUNT;

        RETURN public.encrypt_secure_payload(jsonb_build_object(
            'ok', true,
            'data', jsonb_build_object('insertedCount', affected_rows)
        ));
    END IF;

    IF action_name = 'delete' THEN
        DELETE FROM public.delivery_cards
        WHERE id = (request_payload->>'id')::UUID;

        GET DIAGNOSTICS affected_rows = ROW_COUNT;

        IF affected_rows = 0 THEN
            RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', 'card_not_found'));
        END IF;

        RETURN public.encrypt_secure_payload(jsonb_build_object(
            'ok', true,
            'data', jsonb_build_object('deleted', true)
        ));
    END IF;

    IF action_name = 'export' THEN
        SELECT COALESCE(jsonb_agg(to_jsonb(export_rows)), '[]'::JSONB)
        INTO cards_json
        FROM (
            SELECT card.id, card.name, card.code, card.content, card.status, card.created_at, card.used_at, card.remarks, card.xianyu_order_no, card.plati_order_no
            FROM public.delivery_cards card
            ORDER BY card.created_at DESC
        ) export_rows;

        RETURN public.encrypt_secure_payload(jsonb_build_object(
            'ok', true,
            'data', jsonb_build_object('cards', cards_json)
        ));
    END IF;

    RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', 'unknown_action'));
EXCEPTION
    WHEN unique_violation THEN
        RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', '提取码重复，请重新生成提取码'));
    WHEN OTHERS THEN
        RETURN public.encrypt_secure_payload(jsonb_build_object('ok', false, 'error', SQLERRM));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, auth;

REVOKE EXECUTE ON FUNCTION public.get_payload_crypto_secret() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.encrypt_secure_payload(JSONB) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.decrypt_secure_payload(TEXT, TEXT) FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.redeem_card(TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.redeem_card(TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.redeem_card(TEXT) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.redeem_card_encrypted(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_card_encrypted(TEXT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION public.redeem_card_encrypted(TEXT, TEXT) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_cards_encrypted(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_cards_encrypted(TEXT, TEXT) TO authenticated;
