"use client";

import { useState, useEffect } from 'react';
import { supabaseBrowser } from '@/lib/supabase-browser';

interface Profile {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  element: string | null;
  profile_complete: boolean;
  created_at: string | null;
  updated_at: string | null;
}

interface UseProfileReturn {
  user: any | null;
  profile: Profile | null;
  isLoading: boolean;
  needsOnboarding: boolean;
  error: string | null;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<void>;
  completeOnboarding: (displayName: string) => Promise<void>;
}

export function useProfile(): UseProfileReturn {
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Determine if user needs onboarding based on profile state
  const needsOnboarding = Boolean(
    user && 
    profile && 
    (!profile.profile_complete || !profile.name || profile.name.trim() === '')
  );

  const fetchProfile = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Get current session
      const { data: { session }, error: sessionError } = await supabaseBrowser.auth.getSession();
      
      if (sessionError) {
        console.error('Error getting session:', {
          message: sessionError?.message,
          status: sessionError?.status,
          fullError: sessionError
        });
        setError(sessionError.message || 'Session error');
        return;
      }

      const currentUser = session?.user;
      setUser(currentUser);

      if (!currentUser) {
        setProfile(null);
        return;
      }

      // Fetch profile using the correct column names
      let { data: profileData, error: profileError } = await supabaseBrowser
        .from('profiles')
        .select('id, email, phone, name, element, profile_complete, created_at, updated_at')
        .eq('id', currentUser.id)
        .maybeSingle();

      // The profile should exist with the correct columns, no fallback needed

      if (profileError) {
        console.error('Error fetching profile:', {
          message: profileError?.message,
          code: profileError?.code,
          details: profileError?.details,
          hint: profileError?.hint,
          fullError: profileError
        });
        const errorMessage = profileError?.message || 'Failed to load profile data';
        setError(errorMessage);
        setProfile(null);
        return;
      }

      if (!profileData) {
        // No profile exists yet - the ProfileProvider handles profile creation via triggers
        // Just set profile to null and let the user complete onboarding
        setProfile(null);
      } else {
        setProfile(profileData);
      }

    } catch (err) {
      console.error('Error in fetchProfile:', err);
      setError('Failed to load profile');
      setProfile(null);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshProfile = async () => {
    await fetchProfile();
  };

  const updateProfile = async (updates: Partial<Profile>) => {
    if (!user || !profile) {
      throw new Error('No user or profile to update');
    }

    try {
      // Build safe update payload - ONLY allowed columns, never send updated_at
      // It conflicts with the public_profiles_table view trigger
      const { updated_at, created_at, id, ...safeUpdates } = updates as any;

      // Dev log: print exact payload keys being sent
      if (process.env.NODE_ENV !== "production") console.log('[useProfile.updateProfile] Payload keys:', Object.keys(safeUpdates));

      let { data, error } = await supabaseBrowser
        .from('profiles')
        .update(safeUpdates)
        .eq('id', user.id)
        .select('id, email, phone, name, element, profile_complete, created_at, updated_at, profile_image_url')
        .single();

      if (error) {
        console.error('[useProfile.updateProfile] Error:', error.code, error.message, error);
        throw new Error(error.message);
      }

      setProfile(data);
    } catch (err) {
      console.error('Error updating profile:', err);
      throw err;
    }
  };

  const completeOnboarding = async (displayName: string) => {
    if (!user) {
      throw new Error('No user to update');
    }

    try {
      await updateProfile({
        name: displayName.trim(),
        profile_complete: true
      });
    } catch (err) {
      console.error('Error completing onboarding:', err);
      throw err;
    }
  };

  // Set up auth state listener and initial fetch
  useEffect(() => {
    const { data: { subscription } } = supabaseBrowser.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          // Requests made while this listener runs wait on the sign-in lock it's holding and never finish, so start them after it returns.
          setTimeout(() => void fetchProfile(), 0);
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          setProfile(null);
          setError(null);
          setIsLoading(false);
        }
      }
    );

    // Initial fetch
    fetchProfile();

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return {
    user,
    profile,
    isLoading,
    needsOnboarding,
    error,
    refreshProfile,
    updateProfile,
    completeOnboarding
  };
}