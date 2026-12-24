import { supabase } from '../../../supabase';
import { Car, CarFilterOptions } from '../../../../types';
import { fetchImagesByCarName } from '../cars';

/**
 * Filter interface for car queries
 */
export interface CarFilters {
    make?: string;
    model?: string;
    minPrice?: number;
    maxPrice?: number;
    minYear?: number;
    maxYear?: number;
    drivetrain?: string;
    transmission?: 'Automatic' | 'Manual';
    fuelType?: 'gasoline' | 'hybrid' | 'electric' | 'diesel' | 'petrol' | undefined;
    category?: 'SUV' | 'Sport' | 'Lux';
    seats?: number;
    status?: string;
}

// In-memory copy of the full car list for this visit, so going back to the Cars page
// (or between pages that list cars) shows the cars instantly instead of loading again.
const CARS_CACHE_TTL_MS = 5 * 60 * 1000;
let carsCache: { data: Car[]; at: number } | null = null;

/** The full car list if it was fetched in the last few minutes, otherwise null. */
export function getCachedCars(): Car[] | null {
    if (carsCache && Date.now() - carsCache.at < CARS_CACHE_TTL_MS) return carsCache.data;
    return null;
}

/**
 * Fetch the cars from the database
 * @returns Car[]
 */
export async function fetchCars(limit?: number): Promise<Car[]> {
    if (!limit) {
        const cached = getCachedCars();
        if (cached) return cached;
    }
    try {
        // Exclude deleted cars (Ascuns will be filtered client-side)
        let query = supabase
            .from("Cars")
            .select("*")
            .or('status.is.null,status.neq.deleted')
            .order('id', { ascending: true });

        if (limit) {
            query = query.limit(limit);
        }

        const { data, error } = await query;

        if (error) {
            console.error('Error fetching cars:', error);
            return [];
        }

        if (!limit && data) carsCache = { data, at: Date.now() };
        return data ?? [];
    } catch (err) {
        console.error('Unexpected error in fetchCars:', err);
        return [];
    }
}

/**
 * Fetch paginated cars from the database
 */
export async function fetchCarsPaginated(
    page: number = 1,
    pageSize: number = 10
): Promise<{
    data: Car[];
    total: number;
    page: number;
    pageSize: number;
}> {
    try {
        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;

        const { data, error, count } = await supabase
            .from('Cars')
            .select('*', { count: 'exact' })
            .or('status.is.null,status.neq.deleted')
            .order('id', { ascending: true })
            .range(from, to);

        if (error) {
            console.error('Error fetching paginated cars:', error);
            return {
                data: [],
                total: 0,
                page,
                pageSize,
            };
        }

        return {
            data: data ?? [],
            total: count ?? 0,
            page,
            pageSize,
        };
    } catch (err) {
        console.error('Unexpected error in fetchCarsPaginated:', err);
        return {
            data: [],
            total: 0,
            page,
            pageSize,
        };
    }
}


/**
 * Fetch the cars make from the database
 */
export async function fetchCarsMake() {
    try {
        const { data, error } = await supabase
            .from("Cars")
            .select("make");

        if (error) {
            console.error('Error fetching cars make:', error);
            return [];
        }


        // Make them distinct
        const distinctMakes = [...new Set(data.map(car => car.make))];

        return distinctMakes;
    } catch (err) {
        console.error('Unexpected error in fetchCars:', err);
        return [];
    }
}

/**
 * Fetch the cars models from the database
 */
export async function fetchCarsModels(make: string): Promise<string[]> {
    try {
        const { data, error } = await supabase
            .from("Cars")
            .select("model")
            .eq("make", make);

        if (error) {
            console.error('Error fetching ' + make + ' models:', error);
            return [];
        }


        return data?.map(item => item.model) ?? [];
    } catch (err) {
        console.error('Unexpected error in fetchCars:', err);
        return [];
    }
}

export async function fetchFilteredCarsWithPhotos(filters: CarFilters): Promise<(Car & { mainImage?: string })[]> {
    try {
        const filteredCars = await fetchFilteredCars(filters);

        const carsWithImages = await Promise.all(
            filteredCars.map(async (car) => {
                // Fetch images from storage for this car - use name field if available, otherwise construct from make + model
                let carName = (car as any).name;
                if (!carName || carName.trim() === '') {
                    carName = `${car.make} ${car.model}`;
                }
                const { mainImage, photoGallery } = await fetchImagesByCarName(carName)
                return {
                    ...car,
                    discount_percentage: car.discount_percentage ?? (car as Car & { discount?: number }).discount,
                    image_url: mainImage,
                    photo_gallery: photoGallery
                };
            })
        );


        return carsWithImages;
    } catch (err) {
        console.error('Error fetching filtered cars with photos:', err);
        return [];
    }
}

export async function fetchBookedCarIds(startDate: string, endDate: string): Promise<Set<string>> {
    const ids = new Set<string>();
    const rangeStart = `${startDate} 00:00:00`;
    const rangeEnd = `${endDate} 23:59:59`;

    const [rentalsResult, requestsResult] = await Promise.all([
        supabase
            .from('Rentals')
            .select('car_id, rental_status')
            .lte('start_date', rangeEnd)
            .gte('end_date', rangeStart),
        supabase
            .from('BorrowRequest')
            .select('car_id, status')
            .lte('start_date', rangeEnd)
            .gte('end_date', rangeStart),
    ]);

    if (rentalsResult.error) {
        console.error('Error fetching rentals for availability:', rentalsResult.error);
    } else {
        for (const row of rentalsResult.data ?? []) {
            const status = String(row.rental_status || '').toUpperCase();
            if (status === 'CANCELLED' || status === 'CANCELED') continue;
            if (row.car_id != null) ids.add(String(row.car_id));
        }
    }

    if (requestsResult.error) {
        console.error('Error fetching requests for availability:', requestsResult.error);
    } else {
        for (const row of requestsResult.data ?? []) {
            const status = String(row.status || '').toUpperCase();
            if (status !== 'APPROVED' && status !== 'PROCESSED') continue;
            if (row.car_id != null) ids.add(String(row.car_id));
        }
    }

    return ids;
}
/**
 * Fetch filtered cars from the database
 * @param filters - Filter criteria
 * @returns Car[]
 */
export async function fetchFilteredCars(filters: CarFilters): Promise<Car[]> {
    try {

        let query = supabase
            .from("Cars")
            .select("*");

        // Apply status filter (exclude deleted - Ascuns will be filtered client-side)
        query = query.or('status.is.null,status.neq.deleted');

        // Apply make filter
        if (filters.make) {
            // Handle cases where make might be "Mercedes-AMG" or "Mercedes AMG"
            const makeParts = filters.make.split(' ');
            const firstPart = makeParts[0];
            // Check if make contains the filter (case-insensitive)
            query = query.ilike('make', `${firstPart}%`);
        }

        // Apply model filter (model is part of the make field in this database structure)
        if (filters.model) {
            // Since model is stored as part of make field (e.g., "Mercedes AMG C43"),
            // we search in the make field for the model
            query = query.ilike('model', `%${filters.model}%`);
        }

        // Apply price range filter - use price_2_4_days as the base price for filtering
        if (
            filters.minPrice !== undefined &&
            filters.minPrice !== null &&
            typeof filters.minPrice === "number" &&
            Number.isFinite(filters.minPrice)
        ) {
            query = query.gte('price_2_4_days', filters.minPrice);
        }

        if (
            filters.maxPrice !== undefined &&
            filters.maxPrice !== null &&
            typeof filters.maxPrice === "number" &&
            Number.isFinite(filters.maxPrice)
        ) {
            query = query.lte('price_2_4_days', filters.maxPrice);
        }

        // Apply year range filter
        if (filters.minYear !== undefined) {
            query = query.gte('year', filters.minYear);
        }
        if (filters.maxYear !== undefined) {
            query = query.lte('year', filters.maxYear);
        }

        // Apply transmission filter
        if (filters.transmission) {
            query = query.eq('transmission', filters.transmission);
        }

        // Apply fuel type filter
        if (filters.fuelType) {
            // Map display fuel types to database values
            const fuelTypeMap: Record<string, string> = {
                'Benzina': 'gasoline',
                'Diesel': 'diesel',
                'Electric': 'electric',
                'Hybrid': 'hybrid'
            };
            const dbFuelType = fuelTypeMap[filters.fuelType] || filters.fuelType.toLowerCase();
            query = query.eq('fuel_type', dbFuelType);
        }

        // Apply seats filter
        if (typeof filters.seats === 'number' &&
            Number.isFinite(filters.seats)) {
            query = query.eq('seats', filters.seats);
        }


        // Apply status filter (if specific status requested)
        if (filters.status && filters.status !== 'Any' && filters.status !== 'All') {
            query = query.eq('status', filters.status);
        }

        // Order by id
        query = query.order('id', { ascending: true });

        const { data, error } = await query;

        if (error) {
            console.error('Error fetching filtered cars:', error);
            return [];
        }


        let result = data ?? [];

        // Apply category filter client-side to support legacy formats in DB
        // (single string: "suv", or JSON array string: ["suv","luxury"]).
        if (filters.category) {
            const categoryMap: Record<'SUV' | 'Sport' | 'Lux', string> = {
                SUV: 'suv',
                Sport: 'sports',
                Lux: 'luxury',
            };

            const targetCategory = categoryMap[filters.category];

            result = result.filter((car: any) => {
                const rawCategory = car?.category;
                if (!rawCategory) return false;

                if (Array.isArray(rawCategory)) {
                    return rawCategory
                        .map((c) => String(c).toLowerCase())
                        .includes(targetCategory);
                }

                if (typeof rawCategory === 'string') {
                    const normalized = rawCategory.trim().toLowerCase();

                    // Handle JSON array strings like '["suv","luxury"]'
                    if (normalized.startsWith('[') && normalized.endsWith(']')) {
                        try {
                            const parsed = JSON.parse(rawCategory);
                            if (Array.isArray(parsed)) {
                                return parsed
                                    .map((c) => String(c).toLowerCase())
                                    .includes(targetCategory);
                            }
                        } catch {
                            // fall through to direct string compare
                        }
                    }

                    return normalized === targetCategory;
                }

                return false;
            });
        }

        return result;
    } catch (err) {
        console.error('Unexpected error in fetchFilteredCars:', err);
        return [];
    }
}

/**
 * Fetch cars just with the main image
 * @returns 
 */
export async function fetchCarsWithMainImage(): Promise<(Car[])> {
    const cars = await fetchCars();

    const carsWithImages = await Promise.all(
        cars.map(async (car) => {
            // Fetch images from storage for this car - use name field if available, otherwise construct from make + model
            let carName = (car as any).name;
            if (!carName || carName.trim() === '') {
                carName = `${car.make} ${car.model}`;
            }
            const { mainImage } = await fetchImagesByCarName(carName)
            return {
                ...car,
                discount_percentage: car.discount,
                image_url: mainImage,
            };
        })
    );


    return carsWithImages;
}

/**
 * Fetch cars just with full photo gallery
 *  
 */
export async function fetchCarsWithPhotos(limit?: number): Promise<(Car[])> {
    const cars = await fetchCars(limit);

    const carsWithImages = await Promise.all(
        cars.map(async (car) => {
            // Fetch images from storage for this car - use name field if available, otherwise construct from make + model
            let carName = (car as any).name;
            if (!carName || carName.trim() === '') {
                carName = `${car.make} ${car.model}`;
            }
            const { mainImage, photoGallery } = await fetchImagesByCarName(carName)
            return {
                ...car,
                discount_percentage: car.discount,
                image_url: mainImage,
                photo_gallery: photoGallery
            };
        })
    );

    return carsWithImages;
}

export async function fetchCarsWithMainImageFilteredPaginated(
    filters: CarFilterOptions
): Promise<{ cars: Car[]; total: number }> {

    const page = filters.page || 1;
    const pageSize = filters.pageSize || 10;

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase.from("Cars").select("*", { count: "exact" });

    // Search
    if (filters.searchQuery) {
        const s = `%${filters.searchQuery}%`;
        query = query.or(`make.ilike.${s},model.ilike.${s}`);
    }

    // Status - only filter if status is explicitly set (not null or undefined)
    if (filters.status !== null && filters.status !== undefined) {
        query = query.eq("status", filters.status);
    }

    // Sort
    if (filters.sortBy === "price")
        query = query.order("price_per_day", {
            ascending: filters.sortOrder === "asc",
        });

    if (filters.sortBy === "year")
        query = query.order("year", {
            ascending: filters.sortOrder === "asc",
        });

    if (filters.sortBy === "status")
        query = query.order("status", {
            ascending: filters.sortOrder === "asc",
        });

    // Pagination
    query = query.range(from, to);

    const { data, count, error } = await query;

    if (error || !data) {
        console.error("Error fetching filtered paginated cars:", error);
        return { cars: [], total: 0 };
    }

    // Attach MAIN image only for current page cars
    const carsWithImages = await Promise.all(
        data.map(async (car) => {
            let carName = car.name || `${car.make} ${car.model}`;
            const { mainImage } = await fetchImagesByCarName(carName);

            return { ...car, image_url: mainImage };
        })
    );

    return { cars: carsWithImages, total: count || 0 };
}




