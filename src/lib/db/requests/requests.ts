import { BorrowRequest, BorrowRequestDTO, Car } from '../../../types';
import { getCarPrice } from '../../../utils/car/pricing';
import { calculateRentalDuration } from '../../../utils/date';
import { supabase, supabaseAdmin } from '../../supabase';
import { getStoredUtmParams, sanitizeUtmValue } from '../../utm';
import { fetchCarById, fetchCarIdsByQuery, fetchCarWithImagesById } from '../cars/cars';
import { formatDateForSQL } from '../rentals/rentals';
import { getLoggedUser, getProfileIdForBorrowFkey } from '../user/profile';



/**
 * 
 * @param borrowRequest 
 * @returns 
 */
/**
 * Save a borrow request using admin client to bypass RLS policies
 * @param borrowRequest The borrow request data to save
 * @returns The saved borrow request data
 */
export async function saveBorrowRequest(borrowRequest: any) {
    try {
        // Use supabaseAdmin to bypass RLS policies for borrow request creation
        // This allows unauthenticated users to create borrow requests
        const { data, error } = await supabaseAdmin
            .from('BorrowRequest')
            .insert([borrowRequest])
            .select();

        if (error) {
            console.error('Error saving borrow request:', error.message);
            throw error;
        }


        return data;
    } catch (err) {
        console.error('Unexpected error saving borrow request:', err);
        throw err;
    }
}

/**
 * Fetch all borrow requests from Supabase
 */
export async function fetchBorrowRequests(): Promise<BorrowRequest[]> {
    try {
        const { data, error } = await supabase
            .from('BorrowRequest')
            .select('*')
            .order('requested_at', { ascending: false });

        if (error) {
            console.error('Error fetching borrow requests:', error);
            return [];
        }
        return data;

    } catch (error) {
        console.error('Error in fetchBorrowRequests:', error);
        return [];
    }
}

/** PostgREST filter: the request has any saved ad (UTM) data */
const FROM_ADS_FILTER = 'utm_source.not.is.null,utm_campaign.not.is.null,utm_content.not.is.null';

export async function fetchActiveBorrowRequests(): Promise<BorrowRequest[]> {
    try {
        const { data, error } = await supabase
            .from('BorrowRequest')
            .select('*')
            .in('status', ['PENDING', 'APPROVED', 'PROCESSED'])
            .order('requested_at', { ascending: false });

        if (error) {
            console.error('Error fetching active borrow requests:', error);
            return [];
        }
        return data;

    } catch (error) {
        console.error('Error in fetchActiveBorrowRequests:', error);
        return [];
    }
}

/** How many requests came from an ad, whatever their status. Null on error. */
export async function countAdRequests(): Promise<number | null> {
    const { count, error } = await supabase
        .from('BorrowRequest')
        .select('id', { count: 'exact', head: true })
        .or(FROM_ADS_FILTER);

    if (error) {
        console.error('Error counting ad requests:', error);
        return null;
    }
    return count ?? 0;
}

export async function countPendingBorrowRequests(): Promise<number> {
    try {
        const { count, error } = await supabase
            .from('BorrowRequest')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'PENDING');

        if (error) {
            console.error('Error counting pending borrow requests:', error);
            return 0;
        }
        return count ?? 0;

    } catch (error) {
        console.error('Error in countPendingBorrowRequests:', error);
        return 0;
    }
}

/**
 * Fetch a single borrow request by ID
 */
export async function fetchBorrowRequestById(requestId: string): Promise<BorrowRequestDTO | null> {
    try {
        const { data, error } = await supabase
            .from('BorrowRequest')
            .select('*')
            .eq('id', parseInt(requestId))
            .single();

        if (error) {
            console.error('Error fetching borrow request by ID:', error);
            return null;
        }

        if (!data) {
            return null;
        }

        // Fetch the car data
        const car = await fetchCarWithImagesById(data.car_id);
        if (!car) {
            console.error('Car not found for request:', data.car_id);
            return null;
        }

        // Use the stored total_amount from database, don't recalculate
        const requestDTO: BorrowRequestDTO = {
            id: data.id.toString(),
            car_id: data.car_id.toString(),
            user_id: data.user_id,
            start_date: data.start_date,
            start_time: data.start_time,
            end_date: data.end_date,
            end_time: data.end_time,
            customer_name: data.customer_name,
            customer_first_name: data.customer_first_name,
            customer_last_name: data.customer_last_name,
            customer_email: data.customer_email,
            customer_phone: data.customer_phone,
            comment: data.comment,
            options: data.options,
            status: data.status,
            requested_at: data.requested_at,
            updated_at: data.updated_at,
            price_per_day: data.price_per_day?.toString() || '0',
            total_amount: data.total_amount || 0,
            contract_url: data.contract_url,
            utm_source: data.utm_source ?? null,
            utm_campaign: data.utm_campaign ?? null,
            utm_content: data.utm_content ?? null,
            car: car
        };

        return requestDTO;

    } catch (error) {
        console.error('Error in fetchBorrowRequestById:', error);
        return null;
    }
}

export interface BorrowRequestFilters {
    searchQuery?: string;
    status?: string;
    fromAds?: boolean;
}

/**
 * Fetch borrow requests formatted for display
 */
export async function fetchBorrowRequestsForDisplay(
    page = 1,
    limit = 10,
    filters?: BorrowRequestFilters
): Promise<{ data: BorrowRequestDTO[]; total: number }> {
    try {
        const from = (page - 1) * limit
        const to = from + limit - 1

        let carIds: Awaited<ReturnType<typeof fetchCarIdsByQuery>> | null = null
        if (filters?.searchQuery?.trim()) {
            carIds = await fetchCarIdsByQuery(filters.searchQuery)

            // If no cars match -> return empty instantly
            if (!carIds.length) {
                return { data: [], total: 0 }
            }
        }

        // Pending and other requests are queried separately so that pending ones
        // come first across all pages, not just within the current page
        const buildQuery = (group: 'pending' | 'others', countOnly = false) => {
            let query = supabase
                .from('BorrowRequest')
                .select('*', { count: 'exact', head: countOnly })

            query = group === 'pending'
                ? query.eq('status', 'PENDING')
                : query.or('status.is.null,status.neq.PENDING')

            if (carIds) query = query.in('car_id', carIds)
            if (filters?.status) query = query.eq('status', filters.status)
            if (filters?.fromAds) {
                query = query.or(FROM_ADS_FILTER)
            }

            return query
        }
        const fetchRange = (group: 'pending' | 'others', start: number, end: number) =>
            buildQuery(group)
                .order('start_date', { ascending: false })
                .order('id', { ascending: false }) // stable order between pages
                .range(start, end)

        const [pendingCount, othersCount] = await Promise.all([
            buildQuery('pending', true),
            buildQuery('others', true),
        ])
        const countError = pendingCount.error || othersCount.error
        if (countError) {
            console.error('Error counting requests:', countError)
            return { data: [], total: 0 }
        }

        const pendingTotal = pendingCount.count ?? 0
        const othersTotal = othersCount.count ?? 0
        const othersFrom = Math.max(0, from - pendingTotal)
        const othersTo = to - pendingTotal

        const [pendingPage, othersPage] = await Promise.all([
            from < pendingTotal ? fetchRange('pending', from, to) : null,
            othersTo >= 0 && othersFrom < othersTotal ? fetchRange('others', othersFrom, othersTo) : null,
        ])
        const error = pendingPage?.error || othersPage?.error
        if (error) {
            console.error('Error fetching requests:', error)
            return { data: [], total: 0 }
        }

        const allRequests = [...(pendingPage?.data ?? []), ...(othersPage?.data ?? [])]

        const borrowRequestDTOs = await Promise.all(
            allRequests.map(async (request) => {
                return toBorrowRequestDTO(request)
            })
        )

        return { data: borrowRequestDTOs, total: pendingTotal + othersTotal }

    } catch (err) {
        console.error('Unexpected error fetching requests:', err)
        return { data: [], total: 0 }
    }
}


/**
 * Accept a borrow request and create a rental
 */
export async function acceptBorrowRequest(
    requestId: string
): Promise<{ success: boolean; error?: string }> {
    try {
        // 1️⃣ Fetch the borrow request (must be PENDING)
        const { data: request, error: fetchError } = await supabase
            .from('BorrowRequest')
            .select('*')
            .eq('id', requestId)
            .eq('status', 'PENDING')
            .single();

        if (fetchError || !request) {
            return { success: false, error: 'Request not found or not pending' };
        }

        // 2️⃣ Update request status to APPROVED (rental creation happens later in handleStartRental)
        const { error: updateError } = await supabase
            .from('BorrowRequest')
            .update({ status: 'APPROVED' })
            .eq('id', requestId);

        if (updateError) {
            return { success: false, error: updateError.message || 'Failed to update borrow request' };
        }

        return { success: true };
    } catch (error) {
        console.error('Error accepting borrow request:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        };
    }
}

/**
 * Reject a borrow request
 */
export async function rejectBorrowRequest(
    requestId: string,
    reason?: string
): Promise<{ success: boolean; error?: string }> {
    try {
        // Build the update object dynamically
        const updateData: Record<string, any> = {
            status: 'REJECTED',
            updated_at: new Date().toISOString(),
        };

        if (reason != null && reason.trim() !== '') {
            updateData.reason = reason.trim();
        }

        const { error } = await supabase
            .from('BorrowRequest')
            .update(updateData)
            .eq('id', requestId);

        if (error) {
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        console.error('Error rejecting borrow request:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        };
    }
}


/**
 * Undo reject a borrow request (restore to PENDING)
 */
export async function undoRejectBorrowRequest(requestId: string): Promise<{ success: boolean; error?: string }> {
    try {
        const { error } = await supabase
            .from('BorrowRequest')
            .update({
                status: 'PENDING',
                updated_at: new Date().toISOString()
            })
            .eq('id', requestId);

        if (error) {
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        console.error('Error undoing reject borrow request:', error);
        return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
}

/**
 * Update a borrow request
 */
export async function updateBorrowRequest(
    requestId: string,
    updates: Partial<BorrowRequestDTO>
): Promise<{ success: boolean; error?: string }> {
    try {
        const updateData: any = {
            updated_at: new Date().toISOString()
        };

        if (updates.car_id !== undefined) updateData.car_id = updates.car_id;
        if (updates.start_date !== undefined) updateData.start_date = updates.start_date;
        if (updates.start_time !== undefined) updateData.start_time = updates.start_time;
        if (updates.end_date !== undefined) updateData.end_date = updates.end_date;
        if (updates.end_time !== undefined) updateData.end_time = updates.end_time;
        if (updates.customer_name !== undefined) updateData.customer_name = updates.customer_name;
        if (updates.customer_email !== undefined) updateData.customer_email = updates.customer_email;
        if (updates.customer_phone !== undefined) updateData.customer_phone = updates.customer_phone;
        // if (updates.customer_age !== undefined) updateData.customer_age = updates.customer_age;
        if (updates.comment !== undefined) updateData.comment = updates.comment;
        if (updates.options !== undefined) updateData.options = typeof updates.options === 'string' ? updates.options : JSON.stringify(updates.options);
        if (updates.status !== undefined) updateData.status = updates.status;
        if ((updates as any).contract_url !== undefined) updateData.contract_url = (updates as any).contract_url;
        if ((updates as any).total_amount !== undefined) updateData.total_amount = (updates as any).total_amount;

        const { error } = await supabase
            .from('BorrowRequest')
            .update(updateData)
            .eq('id', requestId);

        if (error) {
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        console.error('Error updating borrow request:', error);
        return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
}

/**
 * Create a new borrow request (by admin)
 */
export async function createBorrowRequest(
    carId: string,
    startDate: string,
    startTime: string,
    endDate: string,
    endTime: string,
    customerName: string,
    customerFirstName: string,
    customerLastName: string,
    customerEmail: string,
    customerPhone: string,
    customerAge?: string,
    comment?: string,
    options?: any,
    totalAmount?: number
): Promise<{ success: boolean; requestId?: string; error?: string }> {
    try {
        // Must be NULL or an existing Profiles.id (FK borrowrequest_user_id_fkey).
        // Signup RPC links rows by customer_email when the customer registers.
        const insertData: any = {
            user_id: null,
            car_id: carId,
            start_date: startDate,
            start_time: startTime,
            end_date: endDate,
            end_time: endTime,
            status: 'APPROVED', // Admin-created requests are automatically approved
            customer_name: customerName,
            customer_first_name: customerFirstName,
            customer_last_name: customerLastName,
            customer_email: customerEmail,
            customer_phone: customerPhone,
            requested_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        if (customerAge) insertData.customer_age = customerAge;
        if (comment) insertData.comment = comment;
        if (options) insertData.options = typeof options === 'string' ? options : JSON.stringify(options);
        if (totalAmount !== undefined) insertData.total_amount = totalAmount;

        const { data, error } = await supabase
            .from('BorrowRequest')
            .insert(insertData)
            .select()
            .single();

        if (error) {
            return { success: false, error: error.message };
        }

        return { success: true, requestId: data.id.toString() };
    } catch (error) {
        console.error('Error creating borrow request:', error);
        return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
}

/**
 * Create a new borrow request (by user - status PENDING)
 */
export async function createUserBorrowRequest(
    request: BorrowRequest
): Promise<{ success: boolean; requestId?: string; error?: string }> {
    try {


        // Application-level security for guest users (since RLS is disabled)
        if (!request.customer_email || !request.customer_first_name || !request.customer_last_name) {
            throw new Error('Missing required customer information for booking')
        }

        // Input sanitization and validation
        const sanitizeInput = (input: string) => input.trim().substring(0, 100) // Max 100 chars, trim whitespace

        request.customer_email = request.customer_email.toLowerCase().trim()
        request.customer_first_name = sanitizeInput(request.customer_first_name)
        request.customer_last_name = sanitizeInput(request.customer_last_name)
        if (request.customer_phone) {
            request.customer_phone = request.customer_phone.trim().substring(0, 20)
        }
        if (request.comment) {
            request.comment = sanitizeInput(request.comment)
        }

        // Email validation
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.customer_email)) {
            throw new Error('Invalid email format')
        }

        // Name validation (supports Unicode letters including Romanian diacritics and Cyrillic)
        if (!/^[\p{L}\s\-']{2,50}$/u.test(request.customer_first_name) ||
            !/^[\p{L}\s\-']{2,50}$/u.test(request.customer_last_name)) {
            throw new Error('Invalid name format')
        }

        // Validate dates are reasonable (not too far in future/past)
        const startDate = new Date(request.start_date)
        const endDate = new Date(request.end_date)
        const now = new Date()
        const maxFutureDate = new Date()
        maxFutureDate.setMonth(maxFutureDate.getMonth() + 6) // Max 6 months ahead

        if (startDate < new Date(now.getFullYear(), now.getMonth(), now.getDate()) || startDate > maxFutureDate) {
            throw new Error('Invalid booking dates - must be today or within 6 months')
        }

        if (endDate <= startDate) {
            throw new Error('End date must be after start date')
        }

        // Enhanced rate limiting and abuse prevention
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000)
        const recentRequests = await supabase
            .from('BorrowRequest')
            .select('id, customer_email, requested_at')
            .eq('customer_email', request.customer_email)
            .gte('requested_at', oneHourAgo.toISOString())

        // Stricter rate limiting: max 3 requests per hour per email
        if (recentRequests.data && recentRequests.data.length >= 3) {
            console.warn('Rate limit exceeded:', {
                email: request.customer_email,
                recentRequests: recentRequests.data.length,
                timeWindow: '1 hour'
            })
            throw new Error('Too many booking requests. Please wait before submitting another request.')
        }

        // Additional abuse prevention: check for suspicious patterns
        const suspiciousPatterns = [
            /<script/i, /javascript:/i, /on\w+\s*=/i, // XSS attempts
            /(\.\.|\/etc|passwd|shadow)/i, // Path traversal
            /([';]+|union.*select|drop.*table)/i // SQL injection attempts
        ]

        const storedUtm = getStoredUtmParams()
        const utmSource = sanitizeUtmValue(request.utm_source ?? storedUtm?.utm_source)
        const utmCampaign = sanitizeUtmValue(request.utm_campaign ?? storedUtm?.utm_campaign)
        const utmContent = sanitizeUtmValue(request.utm_content ?? storedUtm?.utm_content)

        const suspiciousData = [
            request.customer_email,
            request.customer_first_name,
            request.customer_last_name,
            request.comment,
            utmSource ?? undefined,
            utmCampaign ?? undefined,
            utmContent ?? undefined
        ].filter(field => field && suspiciousPatterns.some(pattern => pattern.test(field)))

        if (suspiciousData.length > 0) {
            console.warn('Suspicious booking request detected:', {
                email: request.customer_email,
                timestamp: new Date().toISOString(),
                suspiciousFields: suspiciousData.length
            })
            throw new Error('Invalid request data. Please check your input.')
        }

        // Validate phone number format (basic)
        if (request.customer_phone && !/^[\d\s\-\+\(\)]{7,20}$/.test(request.customer_phone.replace(/\s/g, ''))) {
            throw new Error('Invalid phone number format')
        }

        const finalUserId = await getProfileIdForBorrowFkey();

        // Fetch the car to calculate pricing
        const car = await fetchCarById(request.car_id);
        if (!car) {
            throw new Error('Car not found!');
        }

        // Calculate rental duration to determine correct price tier
        const duration = calculateRentalDuration(
            request.start_date,
            request.start_time || '09:00',
            request.end_date,
            request.end_time || '17:00'
        );
        const rentalDays = duration.days;

        const price_per_day_str = getCarPrice(rentalDays, car)
        const price_per_day = parseFloat(price_per_day_str);

        const insertData: BorrowRequest = {
            user_id: finalUserId,
            car_id: request.car_id,
            start_date: request.start_date,
            start_time: request.start_time,
            end_date: request.end_date,
            end_time: request.end_time,
            price_per_day: price_per_day,
            status: 'PENDING', // User-submitted requests start as PENDING
            customer_name: request.customer_name,
            customer_first_name: request.customer_first_name,
            customer_last_name: request.customer_last_name,
            customer_email: request.customer_email,
            customer_phone: request.customer_phone,
            requested_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            total_amount: request.total_amount,
            comment: request.comment,
            options: request.options
        };

        const hasUtm = Boolean(utmSource || utmCampaign || utmContent);
        const payloadToInsert: BorrowRequest = hasUtm
            ? {
                  ...insertData,
                  utm_source: utmSource,
                  utm_campaign: utmCampaign,
                  utm_content: utmContent,
              }
            : insertData;

        try {
            let { data, error } = await supabase
                .from('BorrowRequest')
                .insert(payloadToInsert)
                .select()
                .single();

            // Graceful fallback if the UTM columns have not been migrated on the DB yet
            if (
                error &&
                hasUtm &&
                (error.code === 'PGRST204' || /utm_(source|campaign|content)/i.test(error.message || ''))
            ) {
                console.warn('UTM columns missing on BorrowRequest, retrying without UTM fields:', error.message);
                const retryResult = await supabase
                    .from('BorrowRequest')
                    .insert(insertData)
                    .select()
                    .single();
                data = retryResult.data;
                error = retryResult.error;
            }

            if (error) {
                console.error('Error creating user borrow request:', error);
                return { success: false, error: error.message };
            }

            return { success: true, requestId: data.id.toString() };
        } catch (error) {
            console.error('Error creating user borrow request:', error);
            return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
        }
    } catch (error) {
        console.error('Error in createUserBorrowRequest:', error);
        return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
}

/**
 * Create a new rental manually (by admin)
 */
export async function createRentalManually(
    userId: string | null,
    carId: string,
    startDate: string,
    startTime: string,
    endDate: string,
    endTime: string,
    totalAmount: number,
    cars: Car[],
    options?: {
        subtotal?: number;
        taxesFees?: number;
        additionalTaxes?: number;
        paymentStatus?: string;
        paymentMethod?: string;
        rentalStatus?: 'CONTRACT' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
        notes?: string;
        specialRequests?: string;
        options?: any; // Service options (unlimitedKm, priorityService, etc.) - stored as JSON
        customerName?: string;
        customerEmail?: string;
        customerPhone?: string;
        customerFirstName?: string;
        customerLastName?: string;
        customerAge?: number;
        requestId?: string | number; // Link to BorrowRequest if rental was created from a request
        contractUrl?: string; // Contract URL if one exists
    }
): Promise<{ success: boolean; rentalId?: string; error?: string }> {
    try {
        const car = cars.find(c => c.id.toString() === carId);
        if (!car) {
            return { success: false, error: 'Car not found' };
        }

        // Calculate rental duration to determine correct price tier
        const duration = calculateRentalDuration(startDate, startTime, endDate, endTime);
        const rentalDays = duration.days;

        // Get the correct price per day based on rental duration
        const pricePerDayStr = getCarPrice(rentalDays, car);
        const pricePerDay = parseFloat(pricePerDayStr) || 0;



        // Calculate subtotal if not provided
        const subtotal = options?.subtotal || (pricePerDay * rentalDays);
        // Calculate taxes (10% of subtotal) if not provided
        const taxesFees = options?.taxesFees || (subtotal * 0.1);
        const additionalTaxes = options?.additionalTaxes || 0;
        // Calculate total if not provided
        const calculatedTotal = subtotal + taxesFees + additionalTaxes;
        const finalTotal = totalAmount > 0 ? totalAmount : calculatedTotal;

        const { data: rental, error } = await supabase
            .from('Rentals')
            .insert({
                user_id: userId,
                car_id: parseInt(carId),
                start_date: startDate,
                start_time: startTime || '09:00',
                end_date: endDate,
                end_time: endTime || '17:00',
                price_per_day: pricePerDay,
                subtotal: subtotal,
                taxes_fees: taxesFees,
                additional_taxes: additionalTaxes,
                total_amount: finalTotal,
                rental_status: options?.rentalStatus || 'ACTIVE',
                payment_status: options?.paymentStatus || 'PENDING',
                payment_method: options?.paymentMethod || null,
                notes: options?.notes || null,
                special_requests: options?.specialRequests || null,
                request_id: options?.requestId ? (typeof options.requestId === 'string' ? parseInt(options.requestId) : options.requestId) : null,
                contract_url: options?.contractUrl || null,
                customer_email: options?.customerEmail || null, // Always store customer email as backup
                // Store full customer info in options JSON
                options: {
                    ...(options?.options || {}),
                    customerInfo: {
                        email: options?.customerEmail,
                        phone: options?.customerPhone,
                        firstName: options?.customerFirstName,
                        lastName: options?.customerLastName,
                        name: options?.customerName
                    }
                },
            })
            .select()
            .single();

        if (error) {
            return { success: false, error: error.message };
        }

        return { success: true, rentalId: rental.id };
    } catch (error) {
        console.error('Error creating rental manually:', error);
        return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
}

/**
 * Backfill customer information for existing rentals that have request_id but null customer data
 */
export async function backfillRentalCustomerInfo(): Promise<{ success: boolean; updated: number; error?: string }> {
    try {
        // Get rentals that have request_id
        const { data: rentalsToUpdate, error: fetchError } = await supabase
            .from('Rentals')
            .select('id, request_id, options, user_id, customer_email')
            .not('request_id', 'is', null);

        if (fetchError) {
            return { success: false, updated: 0, error: fetchError.message };
        }

        if (!rentalsToUpdate || rentalsToUpdate.length === 0) {
            return { success: true, updated: 0 };
        }

        let updatedCount = 0;

        // For each rental, check if it needs customer info backfilled
        for (const rental of rentalsToUpdate) {
            // Skip if rental already has user_id or customer info in options
            const hasUserId = rental.user_id;
            const hasCustomerInfo = rental.options?.customerInfo?.email;

            if (hasUserId && hasCustomerInfo) {
                continue; // Already has customer data
            }

            const { data: requestData, error: requestError } = await supabase
                .from('BorrowRequest')
                .select('user_id, customer_email, customer_phone, customer_first_name, customer_last_name')
                .eq('id', rental.request_id)
                .single();

            if (requestError || !requestData) {
                console.warn(`Could not fetch request data for rental ${rental.id}, request ${rental.request_id}`);
                continue;
            }

            // Prepare update data
            const updateData: any = {};

            // Always try to set user_id if the request has one and rental doesn't
            if (!hasUserId && requestData.user_id) {
                updateData.user_id = requestData.user_id;
            }

            // Always set customer_email as backup if not set
            if (!rental.customer_email && requestData.customer_email) {
                updateData.customer_email = requestData.customer_email;
            }

            // Set customer info in options if not already set
            if (!hasCustomerInfo) {
                updateData.options = {
                    ...(rental.options || {}),
                    customerInfo: {
                        email: requestData.customer_email,
                        phone: requestData.customer_phone,
                        firstName: requestData.customer_first_name,
                        lastName: requestData.customer_last_name
                    }
                };
            }

            if (Object.keys(updateData).length === 0) {
                continue; // Nothing to update
            }

            // Update the rental with customer information
            const { error: updateError } = await supabase
                .from('Rentals')
                .update(updateData)
                .eq('id', rental.id);

            if (updateError) {
                console.error(`Failed to update rental ${rental.id}:`, updateError);
            } else {
                updatedCount++;
            }
        }

        return { success: true, updated: updatedCount };
    } catch (error) {
        console.error('Error in backfillRentalCustomerInfo:', error);
        return { success: false, updated: 0, error: error instanceof Error ? error.message : 'Unknown error' };
    }
}

export async function isDateUnavailable(date: string, carId: string): Promise<boolean> {
    const startOfDay = `${date} 00:00:00`;
    const endOfDay = `${date} 23:59:59`;

    const { data, error } = await supabase
        .from('Rentals')
        .select('id')
        .eq('car_id', carId)
        .eq('rental_status', 'ACTIVE')
        .lte('start_date', endOfDay)
        .gte('end_date', startOfDay);

    if (error) {
        console.error("Error checking date:", error);
        return false;
    }

    return data.length > 0;
}


export async function isDateInActualApprovedRequest(
    date: string,
    carId: string
): Promise<boolean> {
    try {
        const startOfDay = `${date} 00:00:00`;
        const endOfDay = `${date} 23:59:59`;

        const { data, error } = await supabase
            .from('BorrowRequest')
            .select('id')
            .eq('car_id', parseInt(carId))
            .or('status.eq.APPROVED,status.eq.PROCESSED')
            .lte('start_date', endOfDay)
            .gte('end_date', startOfDay);

        if (error) {
            console.error('Error checking date in approved request:', error);
            return false;
        }

        return (data?.length ?? 0) > 0;
    } catch (error) {
        console.error('Error in isDateInActualApprovedRequest:', error);
        return false;
    }
}



/**
 * Get the start date of the earliest future approved rental for a car after a given date
 * @param dateString The reference date (YYYY-MM-DD)
 * @param carId The ID of the car
 * @returns The start date string of the next rental, or null if none found
 */
export async function getEarliestFutureRentalStart(
    dateString: Date | string,
    carId: string
): Promise<string | null> {
    try {
        const { data, error } = await supabase
            .from('Rentals')
            .select('start_date')
            .eq('car_id', carId)
            .eq('rental_status', 'ACTIVE')
            .gt('start_date', dateString) // only future rentals
            .order('start_date', { ascending: true })
            .limit(1);

        if (error) {
            console.error('Error fetching earliest future rental start:', error.message);
            return null;
        }

        if (!data || data.length === 0) {
            return null; // no future rentals
        }

        return data[0].start_date;
    } catch (err) {
        console.error('Unexpected error in getEarliestFutureRentalStart:', err);
        return null;
    }
}

/**
 * Method just for the user !!!
 * @param carId 
 * @param month 
 * @param status 
 * @returns 
 */
export async function fetchBorrowRequestForUserCalendarPage(
    carId?: string,
    month?: Date,
    status?: string
): Promise<BorrowRequestDTO[]> {
    const user = await getLoggedUser();
    if (!user) return [];

    let query = supabase
        .from("BorrowRequest")
        .select("*")
        .eq('user_id', user.id)


    // Filter by month (expects "YYYY-MM")
    if (month) {
        const year = month.getFullYear();
        const m = month.getMonth(); // 0-based: Jan = 0, Dec = 11

        // First day of current month
        const firstDay = formatDateForSQL(year, m, 1);

        // First day of next month using JS Date rollover
        const nextMonthDate = new Date(year, m + 1, 1);
        const nextMonthFirst = formatDateForSQL(
            nextMonthDate.getFullYear(),
            nextMonthDate.getMonth(), // always 0–11
            1
        );

        query = query
            .lt("start_date", nextMonthFirst)
            .gte("end_date", firstDay);
    }


    if (carId) {
        // if there is a selected car, fetch the orders for that car
        query = query.eq('car_id', carId)
    } else {
        // otherwise fetch user's calendar 
        query = query.eq("user_id", user.id)
    }

    if (status) {
        query = query.eq("rental_status", status);
    }

    const { data, error } = await query;

    if (error) {
        console.error("Error fetching rentals calendar:", error);
        return [];
    }

    return Promise.all(
        (data ?? []).map((row: any) =>
            toBorrowRequestDTO(row)
        )
    );
}

export async function fetchUserBorrowRequests(): Promise<BorrowRequestDTO[]> {
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();
    if (!authUser?.id) {
        return [];
    }

    const email = authUser.email?.trim();

    const { data: byUserId, error: errId } = await supabase
        .from('BorrowRequest')
        .select('*')
        .eq('user_id', authUser.id);

    if (errId) {
        console.error('fetchUserBorrowRequests by user_id:', errId);
        return [];
    }

    let byEmail: any[] = [];
    if (email) {
        const { data: emailRows, error: errEmail } = await supabase
            .from('BorrowRequest')
            .select('*')
            .eq('customer_email', email);
        if (errEmail) {
            console.error('fetchUserBorrowRequests by customer_email:', errEmail);
        } else if (emailRows) {
            byEmail = emailRows;
        }
    }

    const merged = new Map<number, any>();
    for (const row of byUserId ?? []) {
        merged.set(row.id, row);
    }
    for (const row of byEmail) {
        merged.set(row.id, row);
    }

    const sorted = Array.from(merged.values()).sort(
        (a, b) =>
            new Date(b.requested_at).getTime() - new Date(a.requested_at).getTime(),
    );

    return Promise.all(sorted.map((row: any) => toBorrowRequestDTO(row)));
}


export async function fetchBorrowRequestForCalendarPage(
    carId?: string,
    month?: Date,
    status?: string
): Promise<BorrowRequestDTO[]> {
    const user = await getLoggedUser();
    if (!user) return [];

    let query = supabase
        .from("BorrowRequest")
        .select("*");

    // Filter by month (expects "YYYY-MM")
    if (month) {
        const year = month.getFullYear();
        const m = month.getMonth(); // 0-based: Jan = 0, Dec = 11

        // First day of current month
        const firstDay = formatDateForSQL(year, m, 1);

        // First day of next month using JS Date rollover
        const nextMonthDate = new Date(year, m + 1, 1);
        const nextMonthFirst = formatDateForSQL(
            nextMonthDate.getFullYear(),
            nextMonthDate.getMonth(), // always 0–11
            1
        );

        query = query
            .lt("start_date", nextMonthFirst)
            .gte("end_date", firstDay);
    }


    if (carId) {
        query = query.eq('car_id', Number(carId));
    }
    if (status) {
        query = query.eq("status", status);
    }


    const { data, error } = await query;

    if (error) {
        console.error("Error fetching borrow requests for admin calendar:", error);
        return [];
    }

    return Promise.all(
        (data ?? []).map((request: BorrowRequest) =>
            toBorrowRequestDTO(request)
        )
    );
}



export async function toBorrowRequestDTO(
    borrowRequest: BorrowRequest,
): Promise<BorrowRequestDTO> {
    if (!borrowRequest.id) {
        throw new Error("BorrowRequest must have an id to convert to DTO");
    }

    const car = await fetchCarById(borrowRequest.car_id);

    return {
        ...borrowRequest,
        id: borrowRequest.id, // guaranteed string now
        car_id: borrowRequest.car_id.toString(),
        price_per_day: borrowRequest.price_per_day.toString(),
        car,
    };
}
