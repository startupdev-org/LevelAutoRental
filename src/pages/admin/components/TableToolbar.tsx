import React from 'react';
import { ChevronDown, Search } from 'lucide-react';

/** Shared search, filter and switch for the admin tables, so they all look the same. */

type TableSearchProps = {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    className?: string;
};

export const TableSearch: React.FC<TableSearchProps> = ({ value, onChange, placeholder, className = '' }) => (
    <div className={`relative flex-1 min-w-0 md:flex-none md:w-80 ${className}`}>
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 w-4 h-4" />
        <input
            type="text"
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full h-11 md:h-10 pl-10 pr-3 bg-white/10 border border-white/10 hover:bg-white/[0.14] rounded-xl focus:outline-none focus:ring-2 focus:ring-white/40 text-white text-sm font-medium placeholder:font-normal placeholder-gray-300 transition-colors"
        />
    </div>
);

type TableSelectProps = {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string }[];
    className?: string;
};

export const TableSelect: React.FC<TableSelectProps> = ({ label, value, onChange, options, className = '' }) => (
    <div className={`relative ${className}`}>
        <select
            aria-label={label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-11 md:h-10 pl-1 pr-6 appearance-none bg-none bg-transparent border-0 text-gray-200 hover:text-white focus:text-white text-sm font-medium cursor-pointer outline-none focus:outline-none focus:ring-0 transition-colors"
        >
            {options.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
            ))}
        </select>
        <ChevronDown className="absolute right-0.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300 pointer-events-none" />
    </div>
);

type TableSwitchProps = {
    checked: boolean;
    onToggle: () => void;
    children: React.ReactNode;
    className?: string;
};

export const TableSwitch: React.FC<TableSwitchProps> = ({ checked, onToggle, children, className = '' }) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`h-11 md:h-10 flex items-center gap-2 px-1 rounded-md text-gray-200 hover:text-white text-sm font-medium whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 transition-colors ${className}`}
    >
        {children}
        <span className={`relative w-8 h-[18px] rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-white/30'}`}>
            <span className={`absolute left-0.5 top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${checked ? 'translate-x-3.5' : ''}`} />
        </span>
    </button>
);
