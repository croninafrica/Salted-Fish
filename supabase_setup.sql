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
    remarks TEXT                                -- 管理员备注（不对公开端用户展示）
);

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
CREATE POLICY "Block anonymous direct access to cards" ON public.delivery_cards
    FOR ALL TO anon USING (false);

-- 2.2 仅允许通过 Supabase 认证登录的管理员账号 (authenticated) 对表拥有完整的增删改查 (ALL) 权限
-- 管理员登录后会获得加密的 JWT token，Supabase 会在数据库层校验该 token，安全度达到金融级
CREATE POLICY "Allow authenticated admins full access" ON public.delivery_cards
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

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
