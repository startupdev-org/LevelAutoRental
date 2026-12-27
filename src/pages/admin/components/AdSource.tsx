import React from 'react';
import { Megaphone } from 'lucide-react';
import { FaFacebook, FaGoogle, FaInstagram, FaMeta, FaTiktok } from 'react-icons/fa6';

interface AdSourceProps {
    request: {
        utm_source?: string | null;
        utm_campaign?: string | null;
        utm_content?: string | null;
        customer_phone?: string | null;
    };
}

type Platform = { label: string; Icon: React.ComponentType<{ className?: string }>; color: string };

const PLATFORMS: Record<string, Platform> = {
    meta: { label: 'Meta', Icon: FaMeta, color: 'text-[#4599FF]' },
    facebook: { label: 'Facebook', Icon: FaFacebook, color: 'text-[#4599FF]' },
    fb: { label: 'Facebook', Icon: FaFacebook, color: 'text-[#4599FF]' },
    instagram: { label: 'Instagram', Icon: FaInstagram, color: 'text-[#F56A9B]' },
    ig: { label: 'Instagram', Icon: FaInstagram, color: 'text-[#F56A9B]' },
    tiktok: { label: 'TikTok', Icon: FaTiktok, color: 'text-white' },
    google: { label: 'Google', Icon: FaGoogle, color: 'text-[#8AB4F8]' },
};

/** "black_friday" -> "Black friday" */
const toReadable = (value?: string | null): string => {
    const text = (value || '').replace(/[_-]+/g, ' ').trim();
    return text.charAt(0).toUpperCase() + text.slice(1);
};

/** "valeria" -> "Video Valeria" (left alone when the name already says video) */
const toVideoName = (value?: string | null): string => {
    const name = toReadable(value);
    return !name || /\bvideo\b/i.test(name) ? name : `Video ${name}`;
};

/**
 * Moldova or diaspora. The ad link decides when its campaign/ad name says so;
 * otherwise it is inferred from the customer's phone prefix.
 */
const getAudience = ({ utm_campaign, utm_content, customer_phone }: AdSourceProps['request']): string => {
    const adText = `${utm_campaign || ''} ${utm_content || ''}`.toLowerCase();
    if (adText.includes('diaspor')) return 'Diaspora';
    if (adText.includes('moldova')) return 'Moldova';

    const phone = (customer_phone || '').replace(/[^\d+]/g, '').replace(/^00/, '+');
    if (/^\+?373/.test(phone) || /^0?[67]\d{7}$/.test(phone)) return 'Moldova';
    return phone.startsWith('+') ? 'Diaspora' : '';
};

const getAd = (request: AdSourceProps['request']) => {
    const { utm_source, utm_campaign, utm_content } = request;
    if (!utm_source && !utm_campaign && !utm_content) return null;

    const platform: Platform = PLATFORMS[(utm_source || '').trim().toLowerCase()]
        ?? { label: toReadable(utm_source), Icon: Megaphone, color: 'text-gray-300' };

    return { platform, name: toVideoName(utm_content), campaign: toReadable(utm_campaign), audience: getAudience(request) };
};

/** One quiet line for the requests list: platform logo, ad name, Moldova/Diaspora. The campaign is in the tooltip. */
export const AdSourceInline: React.FC<AdSourceProps & { className?: string }> = ({ request, className = 'mt-1 max-w-[220px] text-xs' }) => {
    const ad = getAd(request);
    if (!ad) return null;

    const { platform: { Icon, color, label }, name, campaign, audience } = ad;
    const title = name || label || campaign;
    const full = [label, campaign, name, audience].filter(Boolean).join(' · ');

    return (
        <span className={`flex items-center gap-1.5 min-w-0 ${className}`} title={full}>
            <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${color}`} />
            <span className="truncate text-gray-400">
                <span className="font-medium text-gray-200">{title}</span>
                {audience && ` · ${audience}`}
            </span>
        </span>
    );
};

/** One row at the top of a request: which ad, where it ran, and Moldova/Diaspora. */
export const AdSourceDetails: React.FC<AdSourceProps> = ({ request }) => {
    const ad = getAd(request);
    if (!ad) return null;

    const { platform: { Icon, color, label }, name, campaign, audience } = ad;
    const title = name || `Reclamă ${label || campaign}`;
    const place = label === 'Meta' ? 'Facebook / Instagram' : label;

    return (
        <div className="flex items-center gap-4">
            <Icon className={`w-8 h-8 flex-shrink-0 ${color}`} />
            <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-white break-words">{title}</p>
                {name && place && <p className="text-sm text-gray-300">{place}</p>}
            </div>
            {audience && (
                <span className="flex-shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-sm font-semibold text-white">
                    {audience}
                </span>
            )}
        </div>
    );
};
