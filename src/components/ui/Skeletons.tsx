import React from 'react';

/**
 * Loading placeholders that mirror the real layouts, so content can fade in
 * exactly where the gray blocks were (no text, no spinner, no layout jump).
 */

const Block: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`skeleton rounded-lg ${className}`} />
);

/** Same shape as CarCard: photo, title + year, 2x2 specs, price + button. */
export const CarCardSkeleton: React.FC = () => (
  <div className="rounded-3xl overflow-hidden border border-gray-200 bg-white" aria-hidden="true">
    <div className="skeleton h-56" />
    <div className="p-5">
      <div className="flex items-center justify-between mb-5">
        <Block className="h-5 w-2/5" />
        <Block className="h-5 w-12" />
      </div>
      <div className="grid grid-cols-2 gap-4 mb-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-2">
            <Block className="w-8 h-8 shrink-0" />
            <Block className="h-3.5 w-3/5" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <Block className="h-7 w-24" />
        <Block className="h-[42px] w-28 rounded-xl" />
      </div>
    </div>
  </div>
);

export const CarGridSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-5" role="status" aria-label="Loading">
    {Array.from({ length: count }).map((_, i) => (
      <CarCardSkeleton key={i} />
    ))}
  </div>
);

/** Same shape as the car details page: big photo + thumbnails + specs, booking panel on the right. */
export const CarDetailsSkeleton: React.FC = () => (
  <div className="min-h-screen bg-gray-50" role="status" aria-label="Loading">
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-12 mt-20">
      <div className="flex flex-col lg:grid lg:grid-cols-[1fr_460px] gap-12">
        <div>
          <div className="mb-8 lg:hidden">
            <Block className="h-4 w-20 mb-4" />
            <Block className="h-8 w-3/5 mb-3" />
            <Block className="h-4 w-32" />
          </div>
          <div className="skeleton rounded-lg w-full h-[400px] md:h-[620px] mb-6" />
          <div className="grid grid-cols-4 gap-3 mb-10">
            {Array.from({ length: 4 }).map((_, i) => (
              <Block key={i} className="h-20 md:h-28" />
            ))}
          </div>
          <Block className="h-6 w-40 mb-5" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-white border border-gray-200 rounded-2xl p-4">
                <Block className="h-8 w-8 mb-3" />
                <Block className="h-3.5 w-1/2 mb-2" />
                <Block className="h-4 w-3/4" />
              </div>
            ))}
          </div>
        </div>
        <aside className="hidden lg:block">
          <Block className="h-4 w-24 mb-4" />
          <Block className="h-9 w-4/5 mb-3" />
          <Block className="h-4 w-36 mb-8" />
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <Block className="h-8 w-32 mb-6" />
            <Block className="h-12 w-full mb-3 rounded-xl" />
            <Block className="h-12 w-full mb-6 rounded-xl" />
            <Block className="h-4 w-full mb-2" />
            <Block className="h-4 w-2/3 mb-6" />
            <Block className="h-12 w-full rounded-xl" />
          </div>
        </aside>
      </div>
    </div>
  </div>
);
