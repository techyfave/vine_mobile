/** Giving: which wallets/funds a Page offers, and starting a gift. */
import { useQuery } from '@tanstack/react-query';

import { api } from '@/api/client';
import { unwrap } from '@/api/errors';

/** A wallet the viewer may give to: the Page and its active funds. */
export type GivingOption = {
  wallet_id: string;
  page: { slug: string; name: string; logo: string | null };
  currency: string;
  funds: { id: string; name: string; kind: string; description: string }[];
};

/** What the server hands back for the PaymentSheet (Stripe Connect: key + account + ephemeral customer). */
export type GiftPayment = {
  gift_id?: string;
  recurring_gift_id?: string;
  provider: string;
  publishable_key: string;
  stripe_account_id: string;
  customer_id: string;
  customer_ephemeral_key_secret: string;
  payment_intent_client_secret: string;
};

export function useGivingOptions(pageSlug: string | undefined) {
  return useQuery({
    queryKey: ['giving', 'options', pageSlug],
    enabled: Boolean(pageSlug),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/giving/options', { params: { query: { page_slug: pageSlug! } } }),
      ) as unknown as { default: GivingOption | null; alternatives: GivingOption[] },
  });
}

/** Create the gift and get back PaymentSheet params. `idempotency_key`: new per gift, reused to retry. */
export async function startGift(body: {
  wallet_id: string;
  fund_id: string;
  amount_minor: number;
  recurring?: 'weekly' | 'biweekly' | 'monthly';
  live_room_id?: string;
  idempotency_key: string;
}): Promise<GiftPayment> {
  return unwrap(await api.POST('/api/v1/giving/gifts', { body })) as unknown as GiftPayment;
}

/** Open the wallet (ignore "already set up") and return the provider's onboarding URL. */
export async function openGivingSetup(slug: string): Promise<string> {
  try {
    await api.POST('/api/v1/giving/pages/{slug}/wallet', { params: { path: { slug } }, body: {} });
  } catch {
    // 409 = wallet already exists — that still means "set up", carry on to onboarding.
  }
  const res = unwrap(
    await api.POST('/api/v1/giving/pages/{slug}/payout-account/onboarding-link', { params: { path: { slug } } }),
  ) as unknown as { url: string };
  return res.url;
}
