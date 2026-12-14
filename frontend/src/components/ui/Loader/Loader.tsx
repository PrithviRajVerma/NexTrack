import React from 'react';
import { Loader2 } from 'lucide-react';

export interface LoaderProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  text?: string;
}

export const Loader: React.FC<LoaderProps> = ({ className, size = 'md', text }) => {
  const sizes = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
  };

  return (
    <div className={['flex flex-col items-center justify-center gap-2 text-slate-400', className].filter(Boolean).join(' ')}>
      <Loader2 className={['animate-spin text-brand-500', sizes[size]].join(' ')} />
      {text && <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{text}</span>}
    </div>
  );
};
