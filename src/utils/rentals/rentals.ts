import type { OrderDisplay } from '../../types';

const ONGOING_RENTAL_STATUSES = ['ACTIVE', 'CONTRACT'];
const ONGOING_REQUEST_STATUSES = ['APPROVED', 'PROCESSED'];

/** Combine a DB date ("2026-08-24", "2026-08-24 00:00:00", ISO) and a "HH:mm" time into a local Date. */
export function parseOrderDateTime(
    date: string | null | undefined,
    time: string | null | undefined,
    fallbackTime: string
): Date | null {
    const dateMatch = date?.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!dateMatch) return null;

    const [hours, minutes] = (time?.match(/^\d{1,2}:\d{2}/)?.[0] ?? fallbackTime).split(':').map(Number);
    return new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]), hours, minutes);
}

/**
 * Orders under which a car is out right now: not cancelled/completed, already picked up, not yet due back.
 * Dates are checked as well as status because rentals can stay ACTIVE after their return date.
 */
export function getOngoingOrders(orders: OrderDisplay[], now: Date = new Date()): OrderDisplay[] {
    // Once a request has a rental, the rental is the source of truth
    const requestIdsWithRental = new Set(
        orders
            .filter(order => order.type === 'rental' && order.request_id != null)
            .map(order => String(order.request_id))
    );

    return orders.filter(order => {
        const status = (order.status || '').toUpperCase();
        if (order.type === 'request') {
            if (!ONGOING_REQUEST_STATUSES.includes(status) || requestIdsWithRental.has(String(order.id))) return false;
        } else if (!ONGOING_RENTAL_STATUSES.includes(status)) {
            return false;
        }

        const start = parseOrderDateTime(order.pickupDate, order.pickupTime, '09:00');
        const end = parseOrderDateTime(order.returnDate, order.returnTime, '17:00');
        return !!start && !!end && start <= now && now < end;
    });
}
