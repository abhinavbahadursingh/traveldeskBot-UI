import { describe, expect, it } from 'vitest';
import { isGeneratingPayLink } from '../../components/ui/GeneratingPayLink';

const b = (status: string, pay_url: string | null = null) => ({ status, raw: { pay_url } as never });

describe('isGeneratingPayLink', () => {
  it('is on between Confirm and the link', () => {
    for (const s of ['web_confirmed', 'confirmed', 'booking_started', 'web_docs_ready']) expect(isGeneratingPayLink(b(s))).toBe(true);
    expect(isGeneratingPayLink(b('awaiting_payment'))).toBe(true);
  });
  it('is off once the link is there, and for other statuses', () => {
    expect(isGeneratingPayLink(b('awaiting_payment', 'https://letsfg.co/pay/x'))).toBe(false);
    for (const s of ['awaiting_confirm', 'need_documents', 'picked', 'completed', 'cancelled', 'awaiting_approval']) expect(isGeneratingPayLink(b(s))).toBe(false);
  });
});
