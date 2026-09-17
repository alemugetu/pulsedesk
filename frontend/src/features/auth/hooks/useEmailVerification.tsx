/**
 * Email Verification Hook for PulseDesk.
 * 
 * Provides email verification functionality for the verify email page.
 */

import { useState } from 'react';
import { useAuth } from './useAuth';

export function useEmailVerification() {
  const { verifyEmail, resendVerification, authState, clearError } = useAuth();
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isResent, setIsResent] = useState(false);

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    setIsResent(false);
    if (errors.email) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors.email;
        return newErrors;
      });
    }
  };

  const validateEmail = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!email) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleVerify = async (token: string): Promise<boolean> => {
    clearError();
    
    if (!token) {
      setErrors({ token: 'Verification token is required' });
      return false;
    }

    try {
      await verifyEmail(token);
      return true;
    } catch {
      // Error is handled by useAuth
      return false;
    }
  };

  const handleResend = async (e: React.FormEvent): Promise<boolean> => {
    e.preventDefault();
    
    clearError();
    setIsResent(false);
    
    if (!validateEmail()) {
      return false;
    }

    try {
      await resendVerification(email);
      setIsResent(true);
      return true;
    } catch {
      // Error is handled by useAuth
      return false;
    }
  };

  return {
    email,
    errors,
    isLoading: authState.isLoading,
    serverError: authState.error,
    isResent,
    setEmail,
    setIsResent,
    handleEmailChange,
    handleVerify,
    handleResend,
    clearError,
  };
}
