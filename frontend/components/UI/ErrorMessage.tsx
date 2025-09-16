import React from 'react';
import { motion } from 'framer-motion';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';

interface ErrorMessageProps {
  message: string;
  onRetry?: () => void;
  className?: string;
}

const ErrorMessage: React.FC<ErrorMessageProps> = ({ 
  message, 
  onRetry, 
  className = '' 
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`card ${className}`}
    >
      <div className="card-body text-center">
        <ExclamationTriangleIcon className="mx-auto h-12 w-12 text-error-500" />
        <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-white">
          Error
        </h3>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {message}
        </p>
        {onRetry && (
          <div className="mt-4">
            <button
              onClick={onRetry}
              className="btn-primary"
            >
              Try Again
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default ErrorMessage;

