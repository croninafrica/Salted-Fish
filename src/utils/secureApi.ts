import { supabase } from './supabase';
import {
  buildEncryptedQueryString,
  decryptPayload,
  decryptQueryPayload,
  encryptPayload,
  type EncryptedEnvelope,
} from './secureTransport';

export interface CardItem {
  id: string;
  name: string;
  code: string;
  content: string;
  status: 'unused' | 'used';
  created_at: string;
  used_at: string | null;
  remarks: string | null;
  xianyu_order_no?: string | null;
  plati_order_no?: string | null;
}

export interface AdminStats {
  total: number;
  unused: number;
  used: number;
  redeemRate: number;
  products: string[];
}

export interface RedeemResult {
  id: string;
  name: string;
  content: string;
  status: string;
  used_at: string;
}

interface SecureRpcResponse<TData> {
  ok: boolean;
  data?: TData;
  error?: string;
}

interface ListCardsResponse {
  cards: CardItem[];
  totalCount: number;
}

interface InsertBatchResponse {
  insertedCount: number;
}

interface RedeemUrlPayload {
  code?: string;
  card_code?: string;
}

export const getErrorMessage = (err: unknown): string => {
  if (err instanceof Error) {
    return err.message;
  }

  if (err && typeof err === 'object') {
    const errorLike = err as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
      error?: unknown;
      description?: unknown;
    };

    const parts = [
      errorLike.message,
      errorLike.details,
      errorLike.hint,
      errorLike.code ? `code: ${String(errorLike.code)}` : undefined,
      errorLike.error,
      errorLike.description,
    ]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
      .map((part) => part.trim());

    if (parts.length > 0) {
      return parts.join(' | ');
    }

    try {
      return JSON.stringify(err);
    } catch {
      return Object.prototype.toString.call(err);
    }
  }

  return String(err);
};

const normalizeRpcEnvelope = (data: unknown): EncryptedEnvelope => {
  const value = Array.isArray(data) ? data[0] : data;

  if (
    !value ||
    typeof value !== 'object' ||
    typeof (value as EncryptedEnvelope).encrypted_payload !== 'string' ||
    typeof (value as EncryptedEnvelope).iv !== 'string'
  ) {
    throw new Error('加密响应格式无效');
  }

  return value as EncryptedEnvelope;
};

const callEncryptedRpc = async <TData>(functionName: string, payload: unknown): Promise<TData> => {
  if (!supabase) {
    throw new Error('Supabase 尚未配置');
  }

  const encryptedRequest = await encryptPayload(payload);
  const { data, error } = await supabase.rpc(functionName, encryptedRequest);

  if (error) {
    throw error;
  }

  const encryptedResponse = normalizeRpcEnvelope(data);
  const response = await decryptPayload<SecureRpcResponse<TData>>(encryptedResponse);

  if (!response.ok) {
    throw new Error(response.error || '请求失败');
  }

  if (response.data === undefined) {
    throw new Error('加密响应缺少数据');
  }

  return response.data;
};

export const redeemCardSecure = (cardCode: string): Promise<RedeemResult> => {
  return callEncryptedRpc<RedeemResult>('redeem_card_encrypted', {
    card_code: cardCode,
  });
};

export const fetchAdminStatsSecure = (): Promise<AdminStats> => {
  return callEncryptedRpc<AdminStats>('admin_cards_encrypted', {
    action: 'stats',
  });
};

export const fetchCardsSecure = (
  page: number,
  pageSize: number,
  statusFilter: string,
  searchQuery: string
): Promise<ListCardsResponse> => {
  return callEncryptedRpc<ListCardsResponse>('admin_cards_encrypted', {
    action: 'list',
    page,
    page_size: pageSize,
    status_filter: statusFilter,
    search_query: searchQuery,
  });
};

export const insertSingleCardSecure = (card: {
  name: string;
  code: string;
  content: string;
  remarks: string;
  xianyu_order_no: string;
  plati_order_no: string;
}): Promise<{ inserted: boolean }> => {
  return callEncryptedRpc<{ inserted: boolean }>('admin_cards_encrypted', {
    action: 'insert_single',
    card,
  });
};

export const insertBatchCardsSecure = (
  cards: Array<{
    name: string;
    code: string;
    content: string;
    remarks: string;
  }>
): Promise<InsertBatchResponse> => {
  return callEncryptedRpc<InsertBatchResponse>('admin_cards_encrypted', {
    action: 'insert_batch',
    cards,
  });
};

export const deleteCardSecure = (id: string): Promise<{ deleted: boolean }> => {
  return callEncryptedRpc<{ deleted: boolean }>('admin_cards_encrypted', {
    action: 'delete',
    id,
  });
};

export const exportCardsSecure = (): Promise<{ cards: CardItem[] }> => {
  return callEncryptedRpc<{ cards: CardItem[] }>('admin_cards_encrypted', {
    action: 'export',
  });
};

export const buildEncryptedRedeemQuery = (code: string): Promise<string> => {
  return buildEncryptedQueryString({ code });
};

export const readEncryptedRedeemCode = async (params: URLSearchParams): Promise<string | null> => {
  const payload = await decryptQueryPayload<RedeemUrlPayload>(params);
  const code = payload?.code || payload?.card_code || '';
  return code.trim() || null;
};
