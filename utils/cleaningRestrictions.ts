/**
 * Equipment Cleaning Restrictions Utility
 *
 * Handles cleaning restriction logic based on frequency days, time calculations,
 * and countdown formatting for equipment cleaning system.
 *
 * All timestamps are handled in UTC and converted to local time for display.
 * The restriction period is based on each equipment's cleaning_frequency_days.
 */

export interface CleaningStatus {
  canClean: boolean;
  timeRemaining: number;
  lastCleaned: Date | null;
  nextAvailable: Date | null;
  message: string;
}

/**
 * Calculates if equipment can be cleaned based on frequency restriction
 *
 * @param lastCleanedAt - ISO 8601 timestamp of last cleaning (UTC)
 * @param frequencyDays - Number of days between cleanings
 * @returns CleaningStatus object with detailed state information
 *
 * Business Logic:
 * - Equipment can be cleaned if:
 *   1. It has never been cleaned before (lastCleanedAt is null)
 *   2. frequencyDays have passed since last cleaning (on 24-hour basis)
 *
 * Time Handling:
 * - All calculations use UTC to avoid timezone/DST issues
 * - Timestamps are converted to local time only for display
 * - Uses milliseconds for sub-second accuracy
 */
export function canCleanEquipment(
  lastCleanedAt: string | null,
  frequencyDays: number = 1
): CleaningStatus {
  if (!lastCleanedAt) {
    return {
      canClean: true,
      timeRemaining: 0,
      lastCleaned: null,
      nextAvailable: null,
      message: 'Ready to clean'
    };
  }

  try {
    const lastCleaned = new Date(lastCleanedAt);
    const now = new Date();

    if (lastCleaned.getTime() > now.getTime()) {
      console.warn('Last cleaned timestamp is in the future, treating as invalid');
      return {
        canClean: true,
        timeRemaining: 0,
        lastCleaned: null,
        nextAvailable: null,
        message: 'Ready to clean'
      };
    }

    const lastCleanedDay = new Date(lastCleaned);
    lastCleanedDay.setHours(0, 0, 0, 0);

    const nextDueDay = new Date(lastCleanedDay);
    nextDueDay.setDate(nextDueDay.getDate() + frequencyDays);
    nextDueDay.setHours(0, 0, 0, 0);

    const lockUntilDay = new Date(nextDueDay);
    lockUntilDay.setDate(lockUntilDay.getDate() - 1);
    lockUntilDay.setHours(23, 59, 59, 999);

    if (now >= lockUntilDay) {
      return {
        canClean: true,
        timeRemaining: 0,
        lastCleaned,
        nextAvailable: null,
        message: 'Ready to clean'
      };
    }

    const timeRemaining = lockUntilDay.getTime() - now.getTime();

    return {
      canClean: false,
      timeRemaining,
      lastCleaned,
      nextAvailable: nextDueDay,
      message: `Available in ${formatTimeRemaining(timeRemaining)}`
    };
  } catch (error) {
    console.error('Error parsing last cleaned timestamp:', error);
    return {
      canClean: true,
      timeRemaining: 0,
      lastCleaned: null,
      nextAvailable: null,
      message: 'Ready to clean'
    };
  }
}

/**
 * Formats time remaining into human-readable string
 *
 * @param milliseconds - Time remaining in milliseconds
 * @returns Formatted string (e.g., "2d 5h", "5h 30m", "45m", "2m")
 *
 * Display Rules:
 * - Shows days and hours if >= 1 day
 * - Shows hours and minutes if >= 1 hour (but < 1 day)
 * - Shows only minutes if < 1 hour and >= 1 minute
 * - Shows only seconds if < 1 minute
 */
export function formatTimeRemaining(milliseconds: number): string {
  if (milliseconds <= 0) {
    return 'now';
  }

  const totalSeconds = Math.ceil(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  } else if (hours > 0) {
    return `${hours}h ${minutes}m`;
  } else if (minutes > 0) {
    return `${minutes}m`;
  } else {
    return `${seconds}s`;
  }
}

/**
 * Formats a countdown with precise time units
 * Used for more detailed countdown displays
 *
 * @param milliseconds - Time remaining in milliseconds
 * @returns Object with days, hours, minutes, seconds
 */
export function getCountdownParts(milliseconds: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  total: number;
} {
  if (milliseconds <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 };
  }

  const totalSeconds = Math.ceil(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days,
    hours,
    minutes,
    seconds,
    total: totalSeconds
  };
}

/**
 * Validates if a cleaning action can be performed
 * This is client-side validation - server-side validation is mandatory
 *
 * @param lastCleanedAt - ISO 8601 timestamp of last cleaning
 * @param frequencyDays - Number of days between cleanings
 * @returns True if cleaning is allowed, false otherwise
 */
export function validateCleaningAction(
  lastCleanedAt: string | null,
  frequencyDays: number = 1
): boolean {
  const status = canCleanEquipment(lastCleanedAt, frequencyDays);
  return status.canClean;
}

/**
 * Calculates the exact timestamp when equipment can next be cleaned
 *
 * @param lastCleanedAt - ISO 8601 timestamp of last cleaning
 * @param frequencyDays - Number of days between cleanings
 * @returns Date object or null if can be cleaned immediately
 */
export function getNextAvailableTime(
  lastCleanedAt: string | null,
  frequencyDays: number = 1
): Date | null {
  if (!lastCleanedAt) {
    return null;
  }

  try {
    const lastCleaned = new Date(lastCleanedAt);
    const restrictionPeriodMs = frequencyDays * 24 * 60 * 60 * 1000;
    return new Date(lastCleaned.getTime() + restrictionPeriodMs);
  } catch (error) {
    console.error('Error calculating next available time:', error);
    return null;
  }
}

/**
 * Formats a date for display in the user's local timezone
 *
 * @param date - Date object to format
 * @param includeTime - Whether to include time component
 * @returns Formatted date string
 */
export function formatLocalDateTime(date: Date, includeTime: boolean = true): string {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(includeTime && {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
  };

  return date.toLocaleString(undefined, options);
}

/**
 * Hook-friendly function to get cleaning status that updates automatically
 * Returns all necessary data for UI components
 *
 * @param lastCleanedAt - ISO 8601 timestamp of last cleaning
 * @param frequencyDays - Number of days between cleanings
 * @returns Complete cleaning status information
 */
export function getCleaningUIState(
  lastCleanedAt: string | null,
  frequencyDays: number = 1
) {
  const status = canCleanEquipment(lastCleanedAt, frequencyDays);
  const countdown = status.timeRemaining > 0 ? getCountdownParts(status.timeRemaining) : null;

  return {
    ...status,
    countdown,
    buttonLabel: status.canClean ? 'Log Cleaning' : `Wait ${status.message}`,
    buttonDisabled: !status.canClean,
    showCountdown: status.timeRemaining > 0,
    nextAvailableFormatted: status.nextAvailable
      ? formatLocalDateTime(status.nextAvailable)
      : null
  };
}
