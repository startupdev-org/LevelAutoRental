import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
    Search,
    Loader2,
    Plus,
    ArrowLeft,
    ArrowRight,
    ChevronDown,
} from 'lucide-react';
import { FaMeta } from 'react-icons/fa6';
import { useTranslation } from 'react-i18next';
import { BorrowRequestDTO, Car as CarType } from '../../../../types';
import { useNotification } from '../../../../components/ui/NotificationToaster';
import { AdSourceInline } from '../AdSource';
import { CreateRentalModal } from '../modals/CreateRentalModal';
import { EditRequestModal } from '../modals/EditRequestModal';
import { getInitials } from '../../../../utils/customer';
import { getCarName } from '../../../../utils/car/car';
import { BorrowRequestFilters, createBorrowRequest, fetchBorrowRequestsForDisplay, updateBorrowRequest } from '../../../../lib/db/requests/requests';
import { formatDateLocal, formatTimeAgo, parseUtcTimestamp } from '../../../../utils/date';
import { formatPrice } from '../../../../utils/currency';
import { formatTime } from '../../../../utils/time';
import { supabase } from '../../../../lib/supabase';

export const RequestsView: React.FC = () => {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const carId = searchParams.get('carId');
    const { showSuccess, showError } = useNotification();
    const [requests, setRequests] = useState<BorrowRequestDTO[]>([]);
    const [loading, setLoading] = useState(false);
    const [cars] = useState<CarType[]>([]);
    const [showAddRentalModal, setShowAddRentalModal] = useState(false);
    const [selectedCarIdForRental, setSelectedCarIdForRental] = useState<string | undefined>(undefined);
    const [showEditModal, setShowEditModal] = useState(false);
    const [editingRequest, setEditingRequest] = useState<BorrowRequestDTO | null>(null);

    const [currentPage, setCurrentPage] = useState(1);
    const [totalRequests, setTotalRequests] = useState(0);
    const [requestsPerPage] = useState(5);
    const [totalPages, setTotalPages] = useState(0);

    const [status, setStatus] = useState<'PENDING' | 'REJECTED' | 'APPROVED' | 'PROCESSED' | null>(null);
    const [fromAds, setFromAds] = useState(false);

    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearchQuery, setDebouncedSearch] = useState(searchQuery);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery);
            setCurrentPage(1);
        }, 400);

        return () => clearTimeout(timer);
    }, [searchQuery]);



    // Open modal if carId is in URL params
    useEffect(() => {
        if (carId && cars.length > 0) {
            setSelectedCarIdForRental(carId);
            setShowAddRentalModal(true);
            // Remove carId from URL to avoid reopening on refresh
            const newParams = new URLSearchParams(searchParams);
            newParams.delete('carId');
            setSearchParams(newParams, { replace: true });
        }
    }, [carId, cars.length, searchParams, setSearchParams]);

    // Trigger when filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [debouncedSearchQuery, status, fromAds]);

    // Trigger loadRequests when page or filters change
    useEffect(() => {
        loadRequests();
    }, [currentPage, debouncedSearchQuery, status, fromAds]);



    const loadRequests = async () => {
        setLoading(true);
        try {
            const filters = getCurrentFilters();
            const { data, total } = await fetchBorrowRequestsForDisplay(currentPage, requestsPerPage, filters);
            const totalPages = Math.ceil(total / requestsPerPage);
            setRequests(data);
            setTotalRequests(total);
            setTotalPages(totalPages);
        } catch (error) {
            console.error('Failed to load requests:', error);
        } finally {
            setLoading(false);
        }
    };

    const getCurrentFilters = (): BorrowRequestFilters | undefined => {
        if (!debouncedSearchQuery && !status && !fromAds) return undefined

        return {
            searchQuery: debouncedSearchQuery || undefined,
            status: status || undefined,
            fromAds: fromAds || undefined,
        }
    }

    function handleSelectRequest(request: BorrowRequestDTO) {
        // Navigate to request details view
        const requestId = request.id || '';
        setSearchParams({ section: 'requests', requestId: requestId.toString() });
    }

    const goToPage = (page: number) => {
        if (page < 1 || page > totalPages) return;
        setCurrentPage(page);
    };

    return (
        <motion.div
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
        >
            {/* Requests Table Card */}
            <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-xl shadow-lg overflow-hidden">
                {/* Header */}
                <div className="px-3 md:px-6 pt-3 pb-1 md:py-4 border-b border-white/10">
                    <div className="flex flex-col gap-3 md:gap-4">
                        {/* Phone: search + new request, then filters (the page header already shows the title).
                            Desktop: title + new request, then search and filters. */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0 md:gap-y-4">
                            {/* Width leaves room only for the button, so search starts the next row */}
                            <h2 className="hidden md:block md:order-1 md:w-[calc(100%-11rem)] text-xl font-bold text-white">
                                {t('admin.requests.rentalRequests')}
                            </h2>
                            <button
                                onClick={() => navigate('/cars')}
                                className="order-2 md:ml-auto h-11 md:h-10 flex items-center justify-center gap-1.5 pl-3 pr-4 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
                            >
                                <Plus className="w-4 h-4" />
                                <span className="md:hidden">{t('admin.requests.add')}</span>
                                <span className="hidden md:inline">{t('admin.requests.newRequest')}</span>
                            </button>
                            <div className="relative order-1 md:order-3 flex-1 min-w-0 md:flex-none md:w-80">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 w-4 h-4" />
                                <input
                                    type="text"
                                    placeholder={t('admin.placeholders.searchRequests')}
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full h-11 md:h-10 pl-10 pr-3 bg-white/10 border border-white/10 hover:bg-white/[0.14] rounded-xl focus:outline-none focus:ring-2 focus:ring-white/40 text-white text-sm font-medium placeholder:font-normal placeholder-gray-300 transition-colors"
                                />
                            </div>
                            {/* Full-width break: filters go under search on phones */}
                            <div className="order-3 w-full h-1 md:hidden" />
                            <div className="relative order-4 md:ml-4">
                                <select
                                    aria-label={t('admin.requests.status')}
                                    value={status ?? ''}
                                    onChange={(e) => setStatus((e.target.value || null) as typeof status)}
                                    className="h-11 md:h-10 pl-1 pr-6 bg-transparent border-0 text-gray-200 hover:text-white focus:text-white text-sm font-medium cursor-pointer outline-none focus:outline-none focus:ring-0 transition-colors"
                                >
                                    <option value="">{t('admin.requests.filterAll')}</option>
                                    <option value="PENDING">{t('admin.requests.filterInPending')}</option>
                                    <option value="APPROVED">{t('admin.requests.filterApproved')}</option>
                                    <option value="PROCESSED">{t('admin.requests.filterProcessed')}</option>
                                    <option value="REJECTED">{t('admin.requests.filterRejected')}</option>
                                </select>
                                <ChevronDown className="absolute right-0.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300 pointer-events-none" />
                            </div>
                            <button
                                role="switch"
                                aria-checked={fromAds}
                                onClick={() => setFromAds(prev => !prev)}
                                className="order-5 ml-auto md:ml-4 h-11 md:h-10 flex items-center gap-2 px-1 rounded-md text-gray-200 hover:text-white text-sm font-medium whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 transition-colors"
                            >
                                <FaMeta className="w-4 h-4 text-[#4599FF]" />
                                {t('admin.requests.fromAds')}
                                <span className={`relative w-8 h-[18px] rounded-full transition-colors ${fromAds ? 'bg-emerald-500' : 'bg-white/30'}`}>
                                    <span className={`absolute left-0.5 top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${fromAds ? 'translate-x-3.5' : ''}`} />
                                </span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Mobile Cards / Desktop Table */}
                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-white/50" />
                    </div>
                ) : requests.length > 0 ? (
                    <>
                        {/* Mobile Card View */}
                        <div className="block md:hidden p-4 space-y-4">
                            {requests.map((request) => {
                                return (
                                    <div
                                        key={request.id}
                                        className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition cursor-pointer"
                                        onClick={() => {
                                            handleSelectRequest(request)
                                        }}
                                    >
                                        {/* Ad: strip along the top edge, only when the request came from an ad */}
                                        <AdSourceInline request={request} className="-mx-4 -mt-4 mb-4 px-4 py-2 rounded-t-lg bg-white/[0.07] border-b border-white/10 text-[13px]" />

                                        {/* Header: Customer and Status */}
                                        <div className="flex items-start justify-between mb-4">
                                            <div className="flex items-center gap-3 flex-1 min-w-0">
                                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0 shadow-md">
                                                    {getInitials(request.customer_first_name || 'U')}
                                                </div>
                                                <div className="flex flex-col min-w-0 flex-1">
                                                    <span className="font-semibold text-white text-sm truncate">{request.customer_first_name + ' ' + request.customer_last_name}</span>
                                                    {request.customer_phone && (
                                                        <span className="text-gray-400 text-xs truncate">{request.customer_phone}</span>
                                                    )}
                                                </div>
                                            </div>
                                            <span
                                                className={`px-2.5 py-1 rounded-full text-xs font-semibold border backdrop-blur-sm flex-shrink-0 ${request.status === 'PENDING'
                                                    ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/50'
                                                    : request.status === 'APPROVED'
                                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                                                        : request.status === 'PROCESSED'
                                                            ? 'bg-blue-500/20 text-blue-300 border-blue-500/50'
                                                            : 'bg-red-500/20 text-red-300 border-red-500/50'
                                                    }`}
                                            >
                                                {request.status === 'PENDING' ? t('admin.requests.pending') :
                                                    request.status === 'APPROVED' ? t('admin.requests.approved') :
                                                        request.status === 'PROCESSED' ? t('admin.requests.processed') :
                                                            request.status === 'REJECTED' ? t('admin.requests.rejected') : ''
                                                }
                                            </span>
                                        </div>

                                        {/* Car Info */}
                                        <div className="flex items-center gap-3 mb-4 pb-4 border-b border-white/10">
                                            <img
                                                src={request.car.image_url || ''}
                                                alt={getCarName(request.car)}
                                                className="w-12 h-12 object-cover rounded-md border border-white/10 flex-shrink-0"
                                            />
                                            <span className="text-white font-medium text-sm flex-1">{getCarName(request.car)}</span>
                                        </div>

                                        {/* Dates and Amount */}
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <p className="text-gray-400 text-xs mb-1">{t('admin.requests.pickup')}</p>
                                                <p className="text-white text-sm font-medium">{formatDateLocal(request.start_date, t('config.date'))}</p>
                                                <p className="text-gray-400 text-xs">{formatTime(request.start_time)}</p>
                                            </div>
                                            <div>
                                                <p className="text-gray-400 text-xs mb-1">{t('admin.requests.return')}</p>
                                                <p className="text-white text-sm font-medium">{formatDateLocal(request.end_date, t('config.date'))}</p>
                                                <p className="text-gray-400 text-xs">{formatTime(request.end_time)}</p>
                                            </div>
                                        </div>

                                        {/* Amount and Requested At */}
                                        <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 gap-4">
                                            <div>
                                                <p className="text-gray-400 text-xs mb-1">{t('admin.requests.amount')}</p>
                                                <p className="text-white font-semibold text-base">
                                                    {formatPrice(request.total_amount, 'MDL', i18n.language)}
                                                </p>
                                            </div>
                                            {request.requested_at && (
                                                <div>
                                                    <p className="text-gray-400 text-xs mb-1">{t('admin.requests.requestedAt')}</p>
                                                    <p className="text-white text-sm font-medium">{formatTimeAgo(parseUtcTimestamp(request.requested_at), t('config.date'))}</p>
                                                </div>
                                            )}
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
                                            {t('admin.requests.customer')}
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            {t('admin.requests.car')}
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            {t('admin.requests.requestedAt')}
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            {t('admin.requests.pickup')}
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            {t('admin.requests.return')}
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            {t('admin.requests.amount')}
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                            {t('admin.requests.status')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/10">
                                    {requests.map((request) => {
                                        return (
                                            <tr
                                                key={request.id}
                                                className="border-b border-white/10 hover:bg-white/5 transition cursor-pointer"
                                                onClick={() => {
                                                    handleSelectRequest(request)
                                                }}
                                            >
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0 shadow-md">
                                                            {getInitials(request.customer_name || 'U')}
                                                        </div>
                                                        <div className="flex flex-col min-w-0">
                                                            <span className="font-semibold text-white text-sm truncate">{request.customer_name}</span>
                                                            {request.customer_phone && (
                                                                <span className="text-gray-400 text-xs truncate">{request.customer_phone}</span>
                                                            )}
                                                            <AdSourceInline request={request} />
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    {request.car && request.car.image_url && (
                                                        <div className="flex items-center gap-3">

                                                            <img
                                                                src={request.car.image_url}
                                                                alt={request.car?.make}
                                                                className="w-10 h-10 object-cover rounded-md border border-white/10 flex-shrink-0"
                                                            />
                                                            <span className="text-white font-medium text-sm">{getCarName(request.car)}</span>
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4">
                                                    {request.requested_at ? (
                                                        <span className="text-white text-sm font-medium whitespace-nowrap">{formatTimeAgo(parseUtcTimestamp(request.requested_at), t('config.date'))}</span>
                                                    ) : (
                                                        <span className="text-gray-400 text-sm">—</span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex flex-col">
                                                        <span className="text-white text-sm font-medium">{formatDateLocal(request.start_date, t('config.date'))}</span>
                                                        <span className="text-gray-400 text-xs">{formatTime(request.start_time)}</span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex flex-col">
                                                        <span className="text-white text-sm font-medium">{formatDateLocal(request.end_date, t('config.date'))}</span>
                                                        <span className="text-gray-400 text-xs">{formatTime(request.end_time)}</span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className="text-white font-semibold text-sm">
                                                        {formatPrice(request.total_amount, 'MDL', i18n.language)}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span
                                                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border backdrop-blur-sm ${request.status === 'PENDING'
                                                            ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/50'
                                                            : request.status === 'APPROVED'
                                                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                                                                : request.status === 'PROCESSED'
                                                                    ? 'bg-blue-500/20 text-blue-300 border-blue-500/50'
                                                                    : 'bg-red-500/20 text-red-300 border-red-500/50'
                                                            }`}
                                                    >
                                                        {request.status === 'PENDING' ? t('admin.requests.pending') :
                                                            request.status === 'APPROVED' ? t('admin.requests.approved') :
                                                                request.status === 'PROCESSED' ? t('admin.requests.processed') :
                                                                    request.status === 'REJECTED' ? t('admin.requests.rejected') : ''}
                                                    </span>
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
                        {searchQuery ? t('admin.requests.noRequests') : t('admin.requests.noRequests')}
                    </div>
                )}

                {/* Pagination */}
                <div className="px-3 md:px-6 py-3 md:py-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="text-xs md:text-sm text-gray-300 text-center sm:text-left">
                        {t('admin.requests.showing')} {requests.length > 0 ? (currentPage - 1) * requestsPerPage + 1 : 0} {t('admin.requests.to')} {Math.min(currentPage * requestsPerPage, totalRequests)} {t('admin.requests.of')} {totalRequests} {t('admin.requests.requests')}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => goToPage(currentPage - 1)}
                            disabled={currentPage === 1}
                            className="flex items-center gap-1.5 md:gap-2 px-2.5 md:px-3 py-1.5 md:py-2 rounded-lg border border-white/20 bg-white/10 backdrop-blur-xl text-white disabled:opacity-50 hover:bg-white/20 transition-all text-xs md:text-sm"
                        >
                            <ArrowLeft className="w-3.5 h-3.5 md:w-4 md:h-4" />
                            <span className="hidden sm:inline">{t('admin.requests.previous')}</span>
                        </button>
                        <div className="text-xs md:text-sm text-gray-300 px-2">
                            {t('admin.requests.page')} {currentPage} {t('admin.requests.ofPage')} {totalPages || 1}
                        </div>
                        <button
                            onClick={() => goToPage(currentPage + 1)}
                            disabled={currentPage === totalPages || totalPages === 0}
                            className="flex items-center gap-1.5 md:gap-2 px-2.5 md:px-3 py-1.5 md:py-2 rounded-lg border border-white/20 bg-white/10 backdrop-blur-xl text-white disabled:opacity-50 hover:bg-white/20 transition-all text-xs md:text-sm"
                        >
                            <span className="hidden sm:inline">{t('admin.requests.next')}</span>
                            <ArrowRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Add Rental Modal */}
            {showAddRentalModal && (
                <CreateRentalModal
                    cars={cars}
                    initialCarId={selectedCarIdForRental}
                    onSave={async (rentalData) => {
                        try {
                            const result = await createBorrowRequest(
                                rentalData.carId || '',
                                rentalData.pickupDate || '',
                                rentalData.pickupTime || '',
                                rentalData.returnDate || '',
                                rentalData.returnTime || '',
                                rentalData.customerName || '',
                                rentalData.customerFirstName || '',
                                rentalData.customerLastName || '',
                                rentalData.customerEmail || '',
                                rentalData.customerPhone || '',
                                rentalData.customerAge ? String(rentalData.customerAge) : undefined,
                                (rentalData as any).comment,
                                (rentalData as any).options,
                                rentalData.amount
                            );
                            if (result.success) {
                                showSuccess('Request created successfully!');
                                setShowAddRentalModal(false);
                                setSelectedCarIdForRental(undefined);
                                await loadRequests();
                            } else {
                                showError(`Failed to create request: ${result.error || 'Unknown error'}`);
                            }
                        } catch (error) {
                            console.error('Error creating request:', error);
                            showError('An error occurred while creating the request.');
                        }
                    }}
                    onClose={() => {
                        setShowAddRentalModal(false);
                        setSelectedCarIdForRental(undefined);
                    }}
                />
            )}


            {/* Contract Creation Modal */}
            {/* {showContractModal && selectedRentalForContract && (() => {
                const car = cars.find(c => c.id.toString() === selectedRentalForContract.carId);
                return car ? (
                    <ContractCreationModal
                        isOpen={showContractModal}
                        onClose={() => {
                            setShowContractModal(false);
                            setSelectedRentalForContract(null);
                        }}
                        order={selectedRentalForContract as any}
                        car={car}
                        onContractCreated={async () => {
                            setShowContractModal(false);
                            setSelectedRentalForContract(null);
                            await loadRequests();
                        }}
                    />
                ) : null;
            })()} */}


            {/* Edit Request Modal */}
            {showEditModal && editingRequest && (
                <EditRequestModal
                    isOpen={showEditModal}
                    request={editingRequest}
                    onSave={async (updatedData) => {
                        try {
                            if (!editingRequest?.id) {
                                console.error("Editing request has no ID");
                                return;
                            }
                            const result = await updateBorrowRequest(editingRequest.id.toString(), updatedData);
                            if (result.success) {
                                // If this request has been processed into a rental, update the rental's total_amount too
                                if (updatedData.total_amount) {
                                    try {
                                        // Find the associated rental
                                        const { data: rental, error: rentalError } = await supabase
                                            .from('Rentals')
                                            .select('id')
                                            .eq('request_id', editingRequest.id)
                                            .in('rental_status', ['ACTIVE', 'COMPLETED'])
                                            .order('created_at', { ascending: false })
                                            .limit(1)
                                            .single();

                                        if (rental && !rentalError) {
                                            // Update the rental's total_amount
                                            const { error: updateRentalError } = await supabase
                                                .from('Rentals')
                                                .update({ total_amount: updatedData.total_amount })
                                                .eq('id', rental.id);

                                            if (updateRentalError) {
                                                console.warn('Failed to update associated rental total_amount:', updateRentalError);
                                            } else {

                                            }
                                        }
                                    } catch (rentalUpdateError) {
                                        console.warn('Error updating associated rental:', rentalUpdateError);
                                    }
                                }

                                alert(t('admin.requests.requestUpdated'));
                                setShowEditModal(false);
                                setEditingRequest(null);
                                await loadRequests();
                            } else {
                                alert(`${t('admin.requests.requestUpdateFailed')} ${result.error}`);
                            }
                        } catch (error) {
                            console.error('Error updating request:', error);
                            alert(t('admin.requests.requestUpdateErrorOccurred'));
                        }
                    }}
                    onClose={() => {
                        setShowEditModal(false);
                        setEditingRequest(null);
                    }}
                // isOpen={isModa}
                />
            )}
        </motion.div>
    );
};
