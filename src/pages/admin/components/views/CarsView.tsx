import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    Plus,
    Trash2,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    Loader2,
    ChevronDown,
    ChevronRight,
} from 'lucide-react';
import { LuPencil } from 'react-icons/lu';
import { useTranslation } from 'react-i18next';
import { fetchCars, createCar, updateCar } from '../../../../lib/cars';
import { fetchImagesByCarName } from '../../../../lib/db/cars/cars';
import { Car as CarType } from '../../../../types';
import { useNotification } from '../../../../components/ui/NotificationToaster';

// Utility function to format and translate categories
const formatCategories = (category: string | string[] | undefined): string => {
    if (!category) return '';

    const categories = Array.isArray(category) ? category : [category];

    const translatedCategories = categories.map(cat => {
        switch (cat.toLowerCase()) {
            case 'suv': return 'SUV';
            case 'sports': return 'Sport';
            case 'luxury': return 'Lux';
            default: return cat;
        }
    });

    return translatedCategories.join(', ');
};
import { CarDetailsEditView } from './CarDetailsEditView';
import { CarFormModal } from '../modals/CarFormModal';
import { TableSearch } from '../TableToolbar';
import { formatPrice } from '../../../../utils/currency';

export const CarsView: React.FC = () => {
    const { t, i18n } = useTranslation();
    const [searchParams, setSearchParams] = useSearchParams();
    const carId = searchParams.get('carId');
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState<'price' | 'year' | 'status' | 'lastEdited' | null>('lastEdited');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [showAddModal, setShowAddModal] = useState(false);
    const [editingCar, setEditingCar] = useState<CarType | null>(null);
    const [localCars, setLocalCars] = useState<CarType[]>([]);
    const [openPriceDrawers, setOpenPriceDrawers] = useState<Set<number>>(new Set());
    const [loading, setLoading] = useState(true);
    const [togglingCarId, setTogglingCarId] = useState<number | null>(null);
    const [pendingStatus, setPendingStatus] = useState<Map<number, string>>(new Map());
    const [carsWithActiveRentals, setCarsWithActiveRentals] = useState<Set<number>>(new Set());
    const { showSuccess, showError } = useNotification();

    // Fetch cars from Supabase and load images from storage
    useEffect(() => {
        const loadCars = async () => {
            try {
                setLoading(true);
                const fetchedCars = await fetchCars();

                // Fetch active rentals to check which cars are currently rented
                try {
                    const { supabase } = await import('../../../../lib/supabase');
                    const { data: activeRentals } = await supabase
                        .from('Rentals')
                        .select('car_id')
                        .eq('rental_status', 'ACTIVE');

                    if (activeRentals) {
                        const carIdsWithActiveRentals = new Set(
                            activeRentals.map(r => typeof r.car_id === 'number' ? r.car_id : parseInt(r.car_id.toString(), 10))
                        );
                        setCarsWithActiveRentals(carIdsWithActiveRentals);
                    }
                } catch (error) {
                    console.error('Error fetching active rentals:', error);
                }

                // Fetch images from storage for each car
                const carsWithImages = await Promise.all(
                    fetchedCars.map(async (car) => {
                        // Try name field first, then fall back to make + model
                        let carName = (car as any).name;
                        if (!carName || carName.trim() === '') {
                            carName = `${car.make} ${car.model}`;
                        }

                        if (carName.toLowerCase().includes('q7') || car.model?.toLowerCase().includes('q7')) {

                        }

                        try {
                            const { mainImage, photoGallery } = await fetchImagesByCarName(carName);

                            const result = {
                                ...car,
                                image_url: mainImage || car.image_url,
                                photo_gallery: photoGallery.length > 0 ? photoGallery : car.photo_gallery,
                            };
                            if (carName.toLowerCase().includes('q7')) {

                            }
                            return result;
                        } catch (error) {
                            console.warn(`[Admin] Failed to fetch images for car "${carName}":`, error);
                            // Fall back to database URLs if image fetching fails

                            const result = {
                                ...car,
                                image_url: car.image_url,
                                photo_gallery: car.photo_gallery,
                            };
                            if (carName.toLowerCase().includes('q7')) {

                            }
                            return result;
                        }
                    })
                );

                const q7Car = carsWithImages.find(c => (c as any).name?.toLowerCase().includes('q7') || c.model?.toLowerCase().includes('q7'));
                if (q7Car) {

                }
                setLocalCars(carsWithImages);
            } catch (error) {
                console.error('Error loading cars:', error);
            } finally {
                setLoading(false);
            }
        };
        loadCars();
    }, []);

    // Get car status for sorting (based on database status field and active rentals)
    const getCarStatus = (car: CarType): number => {
        // Check if car has active rentals first
        if (carsWithActiveRentals.has(parseInt(car.id, 10))) return 2; // Booked cars go to bottom

        // Normalize status: handle null, empty string, and different cases
        const rawStatus = car.status?.trim() || '';
        const carStatus = rawStatus.toLowerCase();
        // 0 = Available, 1 = Maintenance, 2 = Hidden/Ascuns/Booked (lower number = higher priority)
        if (carStatus === 'ascuns' || carStatus === 'hidden' || carStatus === 'booked' || carStatus === 'borrowed') return 2;
        if (carStatus === 'maintenance') return 1;
        return 0; // Default to available for null/empty/unknown statuses
    };

    // Filter and sort cars
    const filteredCars = useMemo(() => {
        let filtered = localCars.filter(car => {
            // Hide cars with deleted status
            const rawStatus = car.status?.trim() || '';
            const carStatus = rawStatus.toLowerCase();
            if (carStatus === 'deleted') return false;

            const carName = (car as any)?.name || `${car.make || ''} ${car.model || ''}`.trim() || '';
            const matchesSearch = carName.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesSearch;
        });

        // Sort based on selected field
        filtered.sort((a, b) => {
            if (sortBy === 'price') {
                // Sort by the lowest price range (2-4 days) as default
                const aPrice = a.price_2_4_days || a.price_5_15_days || a.price_16_30_days || a.price_over_30_days || 0;
                const bPrice = b.price_2_4_days || b.price_5_15_days || b.price_16_30_days || b.price_over_30_days || 0;
                const diff = aPrice - bPrice;
                return sortOrder === 'asc' ? diff : -diff;
            } else if (sortBy === 'year') {
                // Sort by year only
                const diff = a.year - b.year;
                return sortOrder === 'asc' ? diff : -diff;
            } else if (sortBy === 'status') {
                // Sort by status only
                const statusA = getCarStatus(a);
                const statusB = getCarStatus(b);
                const diff = statusA - statusB;
                return sortOrder === 'asc' ? diff : -diff;
            } else if (sortBy === 'lastEdited') {
                // Sort by last edited (updated_at)
                const aDate = a.updated_at ? new Date(a.updated_at).getTime() : 0;
                const bDate = b.updated_at ? new Date(b.updated_at).getTime() : 0;
                const diff = aDate - bDate;
                return sortOrder === 'asc' ? diff : -diff; // desc = most recent first
            } else {
                // Fallback: sort by last edited
                const aDate = a.updated_at ? new Date(a.updated_at).getTime() : 0;
                const bDate = b.updated_at ? new Date(b.updated_at).getTime() : 0;
                return bDate - aDate; // Most recent first
            }
        });

        return filtered;
    }, [localCars, searchQuery, sortBy, sortOrder]);

    const handleSort = (field: 'price' | 'year' | 'status' | 'lastEdited') => {
        if (sortBy === field) {
            // Toggle sort order if clicking the same field
            setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            // Set new sort field with ascending order (except lastEdited defaults to desc)
            setSortBy(field);
            setSortOrder(field === 'lastEdited' ? 'desc' : 'asc');
        }
    };

    const handleAddCar = () => {
        setEditingCar(null);
        setShowAddModal(true);
    };

    const handleEditCar = (car: CarType) => {
        setEditingCar(car);
        setSearchParams({ section: 'cars', carId: car.id.toString() });
    };

    const handleDeleteCar = async (carId: number) => {
        if (window.confirm(t('admin.cars.confirmDeleteCar'))) {
            try {
                // Find the car to get its details for storage cleanup
                const carToDelete = localCars.find(car => parseInt(car.id, 10) === carId);
                if (!carToDelete) {
                    throw new Error('Car not found');
                }

                // Clean up storage files before marking as deleted
                try {
                    const { supabase } = await import('../../../../lib/supabase');
                    const carName = (carToDelete as any).name || `${carToDelete.make} ${carToDelete.model}`;

                    // Create folder name using the same logic as upload
                    const createFolderName = (name: string): string => {
                        return name
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')
                            .replace(/^-+|-+$/g, '');
                    };

                    const getModelPart = (name: string): string => {
                        const parts = name.trim().split(/\s+/);
                        if (parts.length < 2) return 'car';
                        const modelParts = parts.slice(1);
                        return modelParts
                            .join('-')
                            .toLowerCase()
                            .replace(/[^a-z0-9-]+/g, '-');
                    };

                    const folderName = createFolderName(carName);
                    const modelPart = getModelPart(carName);

                    // Try to delete known image files for this car
                    const filesToDelete = [
                        `${folderName}/${modelPart}-main.jpg`,
                        `${folderName}/${modelPart}-gallery-1.jpg`,
                        `${folderName}/${modelPart}-gallery-2.jpg`,
                        `${folderName}/${modelPart}-gallery-3.jpg`,
                        `${folderName}/${modelPart}-gallery-4.jpg`,
                        `${folderName}/${modelPart}-gallery-5.jpg`
                    ];



                    // Delete files from storage (will not error if files don't exist)
                    const deletePromises = filesToDelete.map(filePath => {
                        return supabase.storage
                            .from('cars')
                            .remove([filePath])
                    .catch(() => {
                        return null;
                    });
                    });

                    await Promise.all(deletePromises);


                } catch (storageError) {
                    console.warn('Storage cleanup failed, but continuing with car deletion:', storageError);
                    // Continue with deletion even if storage cleanup fails
                }

                // Soft delete: update status to 'deleted' instead of actually deleting
                await updateCar(carId, { status: 'deleted' });
                // Reload cars to get updated list (deleted cars will be filtered out)
                const fetchedCars = await fetchCars();
                setLocalCars(fetchedCars);
                showSuccess(t('admin.cars.carDeleted'));
            } catch (error) {
                console.error('Error deleting car:', error);
                showError(t('admin.cars.carDeleteError'));
            }
        }
    };

    const handleToggleStatus = async (car: CarType, e: React.MouseEvent) => {
        e.stopPropagation(); // Prevent row click

        // Check if car has active rentals - if so, don't allow toggle
        if (carsWithActiveRentals.has(parseInt(car.id, 10))) {
            showError(t('admin.cars.cannotToggleRentedCar') || 'Nu poți schimba statusul unei mașini care are închirieri active!');
            return;
        }

        // Calculate new status - toggle between "available" and "ascuns" (hidden)
        const rawStatus = car.status?.trim() || '';
        const carStatus = rawStatus.toLowerCase();
        const isHidden = carStatus === 'ascuns' || carStatus === 'hidden';
        const newStatus = isHidden ? 'available' : 'ascuns';
        const newStatusLabel = isHidden ? t('admin.cars.statusAvailable') : 'Ascuns';
        const carName = (car as any).name || `${car.make} ${car.model}`;

        // Confirm before changing status
        if (!window.confirm(`${t('admin.cars.confirmToggleStatus')} ${carName} ${t('admin.cars.toStatus')} ${newStatusLabel}?`)) {
            return;
        }

        // Set pending status for visual switch change (doesn't trigger sort)
        setPendingStatus(prev => new Map(prev).set(parseInt(car.id, 10), newStatus));
        setTogglingCarId(parseInt(car.id, 10));

        // Wait 0.5 seconds before updating actual status (triggers sort)
        await new Promise(resolve => setTimeout(resolve, 500));

        // Now update the actual status which will trigger re-sort
        setLocalCars(prev => prev.map(c =>
            c.id === car.id ? { ...c, status: newStatus } : c
        ));

        try {
            // Update database
            await updateCar(parseInt(car.id, 10), { status: newStatus });

            // Clear pending status and toggling state
            setPendingStatus(prev => {
                const newMap = new Map(prev);
                newMap.delete(parseInt(car.id, 10));
                return newMap;
            });
            setTogglingCarId(null);
            showSuccess(t('admin.cars.statusUpdated'));
        } catch (error) {
            console.error('Error updating car status:', error);
            // Revert pending status on error
            setPendingStatus(prev => {
                const newMap = new Map(prev);
                newMap.delete(parseInt(car.id, 10));
                return newMap;
            });
            setTogglingCarId(null);
            showError(t('admin.cars.statusUpdateError'));
        }
    };

    const handleSaveCar = async (carData: Partial<CarType>): Promise<number | void> => {
        try {
            if (editingCar) {
                // Update existing car - map form fields to database fields
                const updateData: Partial<CarType> & { name?: string } = {
                    ...carData,
                    name: (carData as any).name,
                    image_url: (carData as any).image || carData.image_url,
                    photo_gallery: (carData as any).photoGallery || carData.photo_gallery,
                    price_2_4_days: (carData as any).price_2_4_days,
                    price_5_15_days: (carData as any).price_5_15_days,
                    price_16_30_days: (carData as any).price_16_30_days,
                    price_over_30_days: (carData as any).price_over_30_days,
                    discount_percentage: (carData as any).discountPercentage !== undefined ? (carData as any).discountPercentage : carData.discount_percentage,
                    fuel_type: (carData as any).fuelType || carData.fuel_type,
                    transmission: (carData as any).transmission,
                    drivetrain: (carData as any).drivetrain,
                };
                const updatedCar = await updateCar(parseInt(editingCar.id, 10), updateData as Partial<CarType>);
                if (updatedCar) {
                    setLocalCars(prev => prev.map(c => c.id === editingCar.id ? updatedCar : c));
                    setShowAddModal(false);
                    setEditingCar(null);
                    // Success notification will be shown by the component
                }
            } else {
                // Add new car - map form fields to database fields
                // Ensure make and model are provided (required fields)
                const make = (carData as any).make || (carData as any).name?.split(' ')[0] || '';
                const model = (carData as any).model || (carData as any).name?.split(' ').slice(1).join(' ') || '';

                if (!make || !model) {
                    throw new Error('Make and Model are required fields');
                }

                const newCar = await createCar({
                    ...carData,
                    name: (carData as any).name,
                    make: make,
                    model: model,
                    image_url: (carData as any).image || carData.image_url,
                    photo_gallery: (carData as any).photoGallery || carData.photo_gallery,
                    fuel_type: (carData as any).fuelType || carData.fuel_type,
                    transmission: (carData as any).transmission,
                    drivetrain: (carData as any).drivetrain,
                    status: 'available',
                } as Partial<CarType>);
                if (newCar) {
                    setLocalCars(prev => [...prev, newCar]);
                    // Success notification will be shown by the component
                    return parseInt(newCar.id, 10);
                }
            }
        } catch (error) {
            console.error('Error saving car:', error);
            // Error notification will be shown by the component
            throw error; // Re-throw to let the component handle it
        }
    };

    // Set editingCar when carId is in URL and car is found
    useEffect(() => {
        if (carId) {
            const car = localCars.find(c => c.id.toString() === carId);
            if (car && (!editingCar || editingCar.id !== car.id)) {
                setEditingCar(car);
            }
        } else {
            // Clear editingCar when no carId in URL
            if (editingCar) {
                setEditingCar(null);
            }
        }
    }, [carId, localCars]);

    // Prevent page refresh when modals are open
    useEffect(() => {
        const isModalOpen = showAddModal || editingCar !== null;

        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (isModalOpen) {
                e.preventDefault();
                e.returnValue = ''; // Chrome requires returnValue to be set
                return ''; // Some browsers show this message
            }
        };

        if (isModalOpen) {
            window.addEventListener('beforeunload', handleBeforeUnload);
        }

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [showAddModal, editingCar]);

    // If carId is in URL, show car details/edit view
    if (carId) {
        const car = localCars.find(c => c.id.toString() === carId);
        if (car) {
            return (
                <CarDetailsEditView
                    car={car}
                    onSave={async (carData) => {
                        try {
                            await handleSaveCar(carData);
                            // Reload cars after update
                            const fetchedCars = await fetchCars();
                            setLocalCars(fetchedCars);
                            // Navigation will be handled by onCancel in CarDetailsEditView
                        } catch (error) {
                            // Error is already handled in handleSaveCar
                        }
                    }}
                    onCancel={() => setSearchParams({ section: 'cars' })}
                />
            );
        } else if (!loading) {
            // Car not found, go back to cars list
            setSearchParams({ section: 'cars' });
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="w-8 h-8 animate-spin text-white" />
            </div>
        );
    }

    return (
        <div className="space-y-6">

            {/* Cars Table Card */}
            <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-xl shadow-lg overflow-hidden">
                {/* Header */}
                <div className="px-3 md:px-6 py-3 md:py-4 border-b border-white/10">
                    {/* Phone: search + add in one row (the page header already shows the title) */}
                    <div className="flex flex-wrap items-center gap-x-2 md:gap-y-4">
                        <h2 className="hidden md:block md:order-1 md:w-[calc(100%-14rem)] text-xl font-bold text-white">
                            {t('admin.cars.allCars')}
                        </h2>
                        <button
                            onClick={handleAddCar}
                            className="order-2 md:ml-auto h-11 md:h-10 flex items-center justify-center gap-1.5 pl-3 pr-4 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
                        >
                            <Plus className="w-4 h-4" />
                            <span className="md:hidden">{t('admin.requests.add')}</span>
                            <span className="hidden md:inline">{t('admin.cars.addNew')}</span>
                        </button>
                        <TableSearch
                            className="order-1 md:order-3"
                            placeholder={t('admin.placeholders.searchCars')}
                            value={searchQuery}
                            onChange={setSearchQuery}
                        />
                    </div>
                </div>

                {/* Mobile Cards / Desktop Table */}
                {filteredCars.length > 0 ? (
                    <>
                        {/* Mobile Card View */}
                        <div className="block md:hidden p-4 space-y-4">
                            {filteredCars.map((car) => {
                                // Use pendingStatus for visual display, actual status for sorting
                                const displayStatus = pendingStatus.get(parseInt(car.id, 10)) || car.status?.trim() || '';
                                const rawStatus = car.status?.trim() || '';
                                const carStatus = rawStatus.toLowerCase() || 'available';
                                const displayStatusLower = displayStatus.toLowerCase() || 'available';
                                const hasActiveRental = carsWithActiveRentals.has(parseInt(car.id, 10));
                                const isBooked = hasActiveRental || displayStatusLower === 'booked' || displayStatusLower === 'borrowed';
                                const isHidden = !isBooked && (displayStatusLower === 'ascuns' || displayStatusLower === 'hidden');
                                const isMaintenance = carStatus === 'maintenance';

                                return (
                                    <div
                                        key={car.id}
                                        className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition cursor-pointer"
                                        onClick={() => handleEditCar(car)}
                                    >
                                        {/* Header: Car Image, Name and Status */}
                                        <div className="flex items-start gap-3 mb-4">
                                            <img
                                                src={(car as any).image || car.image_url || ''}
                                                alt={(car as any).name || `${car.make} ${car.model}`}
                                                className="w-16 h-16 object-cover rounded-md border border-white/10 flex-shrink-0"
                                            />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-start justify-between gap-2 mb-1">
                                                    <h3 className="text-white font-semibold text-sm truncate flex-1">{(car as any).name || `${car.make} ${car.model}`}</h3>
                                                    {!isMaintenance && (
                                                        hasActiveRental ? (
                                                            <span className="px-2 py-1 text-xs font-semibold bg-red-500/20 text-red-300 border border-red-500/50 rounded-full">
                                                                {t('admin.cars.statusBooked')}
                                                            </span>
                                                        ) : (
                                                            <div
                                                                className="flex-shrink-0"
                                                                onClick={(e) => handleToggleStatus(car, e)}
                                                            >
                                                                <button
                                                                    type="button"
                                                                    disabled={togglingCarId === parseInt(car.id, 10)}
                                                                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-white ${togglingCarId === parseInt(car.id, 10)
                                                                        ? 'opacity-50 cursor-wait'
                                                                        : ''
                                                                        } ${isHidden ? 'bg-red-500' : 'bg-emerald-500'
                                                                        }`}
                                                                    role="switch"
                                                                    aria-checked={isHidden}
                                                                    aria-label={isHidden ? 'Ascuns' : t('admin.cars.statusAvailable')}
                                                                >
                                                                    <span
                                                                        className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform duration-500 ${isHidden ? 'translate-x-5' : 'translate-x-0.5'
                                                                            }`}
                                                                    />
                                                                </button>
                                                            </div>
                                                        )
                                                    )}
                                                </div>
                                                <p className="text-gray-400 text-xs mb-2">{car.body} · {car.seats} {t('admin.cars.seats')}</p>
                                                {isMaintenance && (
                                                    <span
                                                        className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold border backdrop-blur-xl bg-yellow-500/20 text-yellow-300 border-yellow-500/50`}
                                                    >
                                                        {t('admin.cars.statusMaintenance')}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Details Grid */}
                                        <div className="grid grid-cols-2 gap-4 mb-3 pb-3 border-b border-white/10">
                                            <div>
                                                <p className="text-gray-400 text-xs mb-1">{t('admin.cars.category')}</p>
                                                <p className="text-white text-sm font-medium">{formatCategories(car.category)}</p>
                                            </div>
                                            <div>
                                                <p className="text-gray-400 text-xs mb-1">{t('admin.cars.year')}</p>
                                                <p className="text-white text-sm font-medium">{car.year}</p>
                                            </div>
                                        </div>

                                        {/* Price Ranges - Collapsible Drawer for Mobile */}
                                        <div className="mb-3 md:mb-3">
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    const carIdNum = parseInt(car.id, 10);
                                                    setOpenPriceDrawers(prev => {
                                                        const newSet = new Set(prev);
                                                        if (newSet.has(carIdNum)) {
                                                            newSet.delete(carIdNum);
                                                        } else {
                                                            newSet.add(carIdNum);
                                                        }
                                                        return newSet;
                                                    });
                                                }}
                                                className="w-full flex items-center justify-between mb-2 md:mb-2 hover:bg-white/5 rounded-lg p-2 -ml-2 md:ml-0 transition-colors"
                                            >
                                                <div className="flex items-center gap-2">
                                                    {openPriceDrawers.has(parseInt(car.id, 10)) ? (
                                                        <ChevronDown className="w-4 h-4 text-gray-400" />
                                                    ) : (
                                                        <ChevronRight className="w-4 h-4 text-gray-400" />
                                                    )}
                                                    <p className="text-gray-400 text-xs font-medium">{t('admin.cars.priceRanges')}</p>
                                                </div>
                                                {car.discount_percentage && car.discount_percentage > 0 && (
                                                    <span className="px-2 py-0.5 text-xs font-semibold bg-red-500/20 text-red-300 border border-red-500/30 rounded-full">
                                                        -{car.discount_percentage}% OFF
                                                    </span>
                                                )}
                                            </button>
                                            <div className={`space-y-1 overflow-hidden transition-all duration-300 md:block ${openPriceDrawers.has(parseInt(car.id, 10)) ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0 md:max-h-[500px] md:opacity-100'
                                                }`}>
                                                {(car.price_2_4_days || 0) > 0 && (
                                                    <div className="bg-white/5 border border-white/10 rounded p-1.5">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-300 text-xs">2-4 zile</span>
                                                            <div className="flex items-center gap-2">
                                                                {car.discount_percentage && car.discount_percentage > 0 && (
                                                                    <span className="text-gray-500 text-xs line-through">
                                                                        {car.price_2_4_days} MDL
                                                                    </span>
                                                                )}
                                                                <span className="text-white font-semibold text-xs">
                                                                    {car.discount_percentage && car.discount_percentage > 0
                                                                        ? Math.round((car.price_2_4_days || 0) * (1 - car.discount_percentage / 100))
                                                                        : car.price_2_4_days
                                                                    } MDL
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                                {(car.price_5_15_days || 0) > 0 && (
                                                    <div className="bg-white/5 border border-white/10 rounded p-1.5">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-300 text-xs">5-15 zile</span>
                                                            <div className="flex items-center gap-2">
                                                                {car.discount_percentage && car.discount_percentage > 0 && (
                                                                    <span className="text-gray-500 text-xs line-through">
                                                                        {car.price_5_15_days} MDL
                                                                    </span>
                                                                )}
                                                                <span className="text-white font-semibold text-xs">
                                                                    {car.discount_percentage && car.discount_percentage > 0
                                                                        ? Math.round((car.price_5_15_days || 0) * (1 - car.discount_percentage / 100))
                                                                        : car.price_5_15_days
                                                                    } MDL
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                                {(car.price_16_30_days || 0) > 0 && (
                                                    <div className="bg-white/5 border border-white/10 rounded p-1.5">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-300 text-xs">16-30 zile</span>
                                                            <div className="flex items-center gap-2">
                                                                {car.discount_percentage && car.discount_percentage > 0 && (
                                                                    <span className="text-gray-500 text-xs line-through">
                                                                        {car.price_16_30_days} MDL
                                                                    </span>
                                                                )}
                                                                <span className="text-white font-semibold text-xs">
                                                                    {car.discount_percentage && car.discount_percentage > 0
                                                                        ? Math.round((car.price_16_30_days || 0) * (1 - car.discount_percentage / 100))
                                                                        : car.price_16_30_days
                                                                    } MDL
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                                {(car.price_over_30_days || 0) > 0 && (
                                                    <div className="bg-white/5 border border-white/10 rounded p-1.5">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-gray-300 text-xs">30+ zile</span>
                                                            <div className="flex items-center gap-2">
                                                                {car.discount_percentage && car.discount_percentage > 0 && (
                                                                    <span className="text-gray-500 text-xs line-through">
                                                                        {car.price_over_30_days} MDL
                                                                    </span>
                                                                )}
                                                                <span className="text-white font-semibold text-xs">
                                                                    {car.discount_percentage && car.discount_percentage > 0
                                                                        ? Math.round((car.price_over_30_days || 0) * (1 - car.discount_percentage / 100))
                                                                        : car.price_over_30_days
                                                                    } MDL
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Actions */}
                                        <div className="flex items-center justify-start gap-1 pt-2" onClick={(e) => e.stopPropagation()}>
                                            <button
                                                onClick={() => handleEditCar(car)}
                                                className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white hover:text-gray-300 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors"
                                                title={t('admin.common.edit')}
                                            >
                                                {/* @ts-ignore - react-icons type compatibility */}
                                                <LuPencil className="w-3.5 h-3.5" />
                                                <span>{t('admin.cars.edit')}</span>
                                            </button>
                                            <button
                                                onClick={() => handleDeleteCar(parseInt(car.id, 10))}
                                                className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-300 hover:text-red-200 bg-red-500/5 border border-red-500/20 rounded-lg hover:bg-red-500/10 transition-colors"
                                                title={t('admin.common.delete')}
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                <span>{t('admin.cars.delete')}</span>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Desktop Table View */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="min-w-full divide-y divide-white/10">
                                <thead className="bg-white/5">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            {t('admin.requests.car')}
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            {t('admin.cars.category')}
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            <button
                                                onClick={() => handleSort('price')}
                                                className="flex items-center gap-1.5 uppercase tracking-wider hover:text-white transition-colors"
                                            >
                                                {t('admin.cars.priceRanges')}
                                                {sortBy === 'price' ? (
                                                    sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                                                ) : (
                                                    <ArrowUpDown className="w-3 h-3 opacity-50" />
                                                )}
                                            </button>
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            <button
                                                onClick={() => handleSort('year')}
                                                className="flex items-center gap-1.5 uppercase tracking-wider hover:text-white transition-colors"
                                            >
                                                {t('admin.cars.year')}
                                                {sortBy === 'year' ? (
                                                    sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                                                ) : (
                                                    <ArrowUpDown className="w-3 h-3 opacity-50" />
                                                )}
                                            </button>
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            <button
                                                onClick={() => handleSort('status')}
                                                className="flex items-center gap-1.5 uppercase tracking-wider hover:text-white transition-colors"
                                            >
                                                {t('admin.cars.status')}
                                                {sortBy === 'status' ? (
                                                    sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                                                ) : (
                                                    <ArrowUpDown className="w-3 h-3 opacity-50" />
                                                )}
                                            </button>
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            {t('admin.cars.actions')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/10">
                                    {filteredCars.map((car) => {
                                        // Use pendingStatus for visual display, actual status for sorting
                                        const displayStatus = pendingStatus.get(parseInt(car.id, 10)) || car.status?.trim() || '';
                                        const rawStatus = car.status?.trim() || '';
                                        const carStatus = rawStatus.toLowerCase() || 'available';
                                        const displayStatusLower = displayStatus.toLowerCase() || 'available';
                                        const hasActiveRental = carsWithActiveRentals.has(parseInt(car.id, 10));
                                        const isBooked = hasActiveRental || displayStatusLower === 'booked' || displayStatusLower === 'borrowed';
                                        const isHidden = !isBooked && (displayStatusLower === 'ascuns' || displayStatusLower === 'hidden');
                                        const isMaintenance = carStatus === 'maintenance';
                                        return (
                                            <tr
                                                key={car.id}
                                                className="hover:bg-white/5 transition-colors cursor-pointer"
                                                onClick={() => handleEditCar(car)}
                                            >
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <img
                                                            src={(car as any).image || car.image_url || ''}
                                                            alt={(car as any).name || `${car.make} ${car.model}`}
                                                            className="w-10 h-10 object-cover rounded-md border border-white/10 flex-shrink-0"
                                                        />
                                                        <div>
                                                            <p className="text-white font-semibold text-sm">{(car as any).name || `${car.make} ${car.model}`}</p>
                                                            <p className="text-gray-400 text-xs">{car.body} · {car.seats} {t('admin.cars.seats')}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className="px-2 py-1 text-xs font-semibold bg-white/10 text-gray-300 rounded capitalize">
                                                        {formatCategories(car.category)}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-1">
                                                        {(car.price_2_4_days) > 0 && (
                                                            <span className="bg-white/5 border border-white/10 rounded px-2 py-1 text-white font-semibold text-xs">
                                                                {car.discount_percentage && car.discount_percentage > 0
                                                                    ? Math.round((car.price_2_4_days || 0) * (1 - car.discount_percentage / 100))
                                                                    : formatPrice(car.price_2_4_days, 'MDL', i18n.language)}
                                                            </span>
                                                        )}
                                                        {(car.price_5_15_days || 0) > 0 && (
                                                            <span className="bg-white/5 border border-white/10 rounded px-2 py-1 text-white font-semibold text-xs">
                                                                {car.discount_percentage && car.discount_percentage > 0
                                                                    ? Math.round((car.price_5_15_days || 0) * (1 - car.discount_percentage / 100))
                                                                    : formatPrice(car.price_5_15_days, 'MDL', i18n.language)}
                                                            </span>
                                                        )}
                                                        {(car.price_16_30_days || 0) > 0 && (
                                                            <span className="bg-white/5 border border-white/10 rounded px-2 py-1 text-white font-semibold text-xs">
                                                                {car.discount_percentage && car.discount_percentage > 0
                                                                    ? Math.round((car.price_16_30_days || 0) * (1 - car.discount_percentage / 100))
                                                                    : formatPrice(car.price_16_30_days, 'MDL', i18n.language)}
                                                            </span>
                                                        )}
                                                        {(car.price_over_30_days || 0) > 0 && (
                                                            <span className="bg-white/5 border border-white/10 rounded px-2 py-1 text-white font-semibold text-xs">
                                                                {car.discount_percentage && car.discount_percentage > 0
                                                                    ? Math.round((car.price_over_30_days || 0) * (1 - car.discount_percentage / 100))
                                                                    : formatPrice(car.price_over_30_days, 'MDL', i18n.language)}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 text-white text-sm font-medium">{car.year}</td>
                                                <td className="px-6 py-4">
                                                    {isMaintenance ? (
                                                        <span
                                                            className={`px-2.5 py-1 rounded-full text-xs font-semibold border backdrop-blur-sm bg-yellow-500/20 text-yellow-300 border-yellow-500/50`}
                                                        >
                                                            {t('admin.cars.statusMaintenance')}
                                                        </span>
                                                    ) : hasActiveRental ? (
                                                        <span
                                                            className={`px-2.5 py-1 rounded-full text-xs font-semibold border backdrop-blur-sm bg-red-500/20 text-red-300 border-red-500/50`}
                                                        >
                                                            {t('admin.cars.statusBooked')}
                                                        </span>
                                                    ) : (
                                                        <div
                                                            className="flex items-center gap-2"
                                                            onClick={(e) => handleToggleStatus(car, e)}
                                                        >
                                                            <button
                                                                type="button"
                                                                disabled={togglingCarId === parseInt(car.id, 10)}
                                                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-white ${togglingCarId === parseInt(car.id, 10)
                                                                    ? 'opacity-50 cursor-wait'
                                                                    : ''
                                                                    } ${isHidden ? 'bg-red-500' : 'bg-emerald-500'
                                                                    }`}
                                                                role="switch"
                                                                aria-checked={isHidden}
                                                                aria-label={isHidden ? 'Ascuns' : t('admin.cars.statusAvailable')}
                                                            >
                                                                <span
                                                                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-500 ${isHidden ? 'translate-x-6' : 'translate-x-1'
                                                                        }`}
                                                                />
                                                            </button>
                                                            <span className="text-xs text-gray-400">
                                                                {isHidden ? 'Ascuns' : t('admin.cars.statusAvailable')}
                                                            </span>
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                                        <button
                                                            onClick={() => handleEditCar(car)}
                                                            className="p-2 text-white hover:text-gray-300 transition-colors"
                                                            title={t('admin.common.edit')}
                                                        >
                                                            {/* @ts-ignore - react-icons type compatibility */}
                                                            <LuPencil className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteCar(parseInt(car.id, 10))}
                                                            className="p-2 text-red-300 hover:text-red-200 transition-colors"
                                                            title={t('admin.common.delete')}
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                ) : (
                    <div className="px-6 py-12 text-center text-gray-400">
                        {searchQuery ? t('admin.cars.noCars') : t('admin.cars.noCars')}
                    </div>
                )}
            </div>

            {/* Add/Edit Car Modal */}
            {showAddModal && (
                <CarFormModal
                    car={editingCar}
                    onSave={async (carData) => {
                        try {
                            const result = await handleSaveCar(carData);
                            // Reload cars after save
                            const fetchedCars = await fetchCars();
                            setLocalCars(fetchedCars);
                            return result;
                        } catch (error) {
                            throw error;
                        }
                    }}
                    onClose={() => {
                        setShowAddModal(false);
                        setEditingCar(null);
                    }}
                />
            )}
        </div>
    );
};

