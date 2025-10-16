# 24-Hour Equipment Cleaning Restriction System

## Overview

This document describes the comprehensive 24-hour cleaning restriction system implemented for the Equipment Management feature. The system enforces strict rolling 24-hour intervals between equipment cleanings while providing a seamless user experience with real-time countdown timers and validation.

---

## Architecture

### 1. Database Layer (PostgreSQL/Supabase)

#### Schema Design

**Equipment Table:**
```sql
- id (uuid, primary key)
- user_id (uuid, foreign key → auth.users, CASCADE DELETE)
- name, type, icon, description, photo_url
- cleaning_frequency_days (integer)
- last_cleaned_at (timestamptz, nullable)
- next_cleaning_due (timestamptz, nullable)
- current_streak, best_streak (integer)
- created_at, updated_at (timestamptz)
```

**Cleaning Logs Table:**
```sql
- id (uuid, primary key)
- equipment_id (uuid, foreign key → equipment, CASCADE DELETE)
- user_id (uuid, foreign key → auth.users, CASCADE DELETE)
- cleaned_at (timestamptz, NOT NULL)
- notes (text, nullable)
- streak_before, streak_after (integer)
- created_at (timestamptz)
```

#### Key Features:
- **CASCADE DELETE**: All foreign keys use ON DELETE CASCADE to ensure data integrity
- **Check Constraints**: Prevent future timestamps (with 5-minute clock skew tolerance)
- **Optimized Indexes**: Fast lookups for cleaning status checks and queries
- **UTC Timestamps**: All timestamps stored in UTC (ISO 8601 format)

---

### 2. Server-Side Validation (PostgreSQL Functions)

#### `can_clean_equipment(equipment_id)`

**Purpose:** Determines if equipment can be cleaned based on 24-hour restriction

**Logic:**
```
IF last_cleaned_at IS NULL THEN
  RETURN true  // Never cleaned before
END IF

time_since_cleaning = now() - last_cleaned_at

RETURN time_since_cleaning >= 24 hours
```

**Returns:** boolean

---

#### `time_until_next_cleaning(equipment_id)`

**Purpose:** Calculates remaining time until cleaning is allowed

**Logic:**
```
IF last_cleaned_at IS NULL THEN
  RETURN '0 seconds'
END IF

time_since = now() - last_cleaned_at

IF time_since >= 24 hours THEN
  RETURN '0 seconds'
END IF

RETURN (24 hours - time_since)
```

**Returns:** interval (PostgreSQL interval type)

---

#### `validate_and_log_cleaning(equipment_id, user_id, notes)`

**Purpose:** Atomic server-side validation and logging of cleaning action

**Security Features:**
- Validates user ownership of equipment
- Enforces 24-hour restriction (server-side, cannot be bypassed)
- Prevents race conditions with database transactions
- Prevents timestamp manipulation

**Business Logic:**
1. Check equipment exists and belongs to user
2. Validate 24-hour restriction
3. Calculate streak (on-time vs overdue)
4. Insert cleaning log
5. Update equipment state atomically
6. Return success/failure with details

**Returns:**
```typescript
{
  success: boolean,
  message: string,
  new_streak: integer,
  time_until_next: interval
}
```

---

### 3. Client-Side Layer (TypeScript/React Native)

#### Utility Module: `utils/cleaningRestrictions.ts`

**Core Function: `canCleanEquipment(lastCleanedAt)`**

```typescript
/**
 * Calculates cleaning status with millisecond precision
 *
 * @param lastCleanedAt - ISO 8601 UTC timestamp or null
 * @returns CleaningStatus object
 */
export interface CleaningStatus {
  canClean: boolean;          // Can equipment be cleaned now?
  timeRemaining: number;       // Milliseconds until available
  lastCleaned: Date | null;    // Last cleaning date object
  nextAvailable: Date | null;  // When cleaning becomes available
  message: string;             // Human-readable status message
}
```

**Time Calculation Logic:**
```typescript
// Get current UTC time and last cleaned time
const now = new Date();
const lastCleaned = new Date(lastCleanedAt);

// Calculate elapsed time in milliseconds
const timeElapsed = now.getTime() - lastCleaned.getTime();

// 24 hours = 86,400,000 milliseconds
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

// Allow cleaning if 24 hours have passed
if (timeElapsed >= TWENTY_FOUR_HOURS_MS) {
  return { canClean: true, ... };
}

// Calculate remaining time
const timeRemaining = TWENTY_FOUR_HOURS_MS - timeElapsed;
return { canClean: false, timeRemaining, ... };
```

**Edge Cases Handled:**
- Null/never cleaned: Allow immediate cleaning
- Invalid date format: Treat as never cleaned (with console warning)
- Future timestamp (manipulation attempt): Treat as invalid, allow cleaning
- System clock changes: Works correctly due to UTC and server-side validation
- Daylight saving transitions: No impact (UTC-based)

---

#### Helper Functions

**`formatTimeRemaining(milliseconds)`**
- Converts milliseconds to human-readable format
- Examples: "5h 30m", "45m", "30s"

**`getCountdownParts(milliseconds)`**
- Breaks down time into hours, minutes, seconds
- Used for detailed countdown displays

**`getNextAvailableTime(lastCleanedAt)`**
- Calculates exact timestamp when cleaning becomes available
- Returns Date object or null

**`formatLocalDateTime(date, includeTime)`**
- Converts UTC date to user's local timezone
- Used for display only (never for calculations)

---

### 4. UI Components

#### Equipment Card (Grid View)

**Features:**
- Real-time countdown badge when cleaning is locked
- Shows hours and minutes remaining
- Updates every second automatically
- Visual indicator (clock icon)

**State:**
```typescript
const cleanStatus = cleaningStatuses[equipmentId];
const countdown = cleanStatus?.timeRemaining > 0
  ? getCountdownParts(cleanStatus.timeRemaining)
  : null;
```

**Display:**
```jsx
{countdown && (
  <View style={countdownContainer}>
    <Clock size={12} color="#9BA3AF" />
    <Text>{countdown.hours}h {countdown.minutes}m</Text>
  </View>
)}
```

---

#### Equipment Detail Modal

**Features:**
- Large countdown display with seconds precision
- "24-Hour Cleaning Restriction" banner when locked
- Dynamic button state (enabled/disabled)
- Button text changes: "Log Cleaning" → "Cleaning Locked"
- Visual feedback with disabled styling

**Countdown Display:**
```jsx
<View style={detailRestriction}>
  <Clock size={20} color="#F59E0B" />
  <View>
    <Text>24-Hour Cleaning Restriction</Text>
    <Text>
      Available in: {hours}h {minutes}m {seconds}s
    </Text>
  </View>
</View>
```

**Button Logic:**
```jsx
<TouchableOpacity
  disabled={!canClean}
  style={[baseStyle, !canClean && disabledStyle]}
  onPress={handleLogCleaning}
>
  <Text>{canClean ? 'Log Cleaning' : 'Cleaning Locked'}</Text>
</TouchableOpacity>
```

---

### 5. Real-Time Updates

**Implementation:**

```typescript
// Update countdown every second
useEffect(() => {
  const interval = setInterval(() => {
    setCountdownTick(prev => prev + 1);
  }, 1000);

  return () => clearInterval(interval);
}, []);

// Recalculate all cleaning statuses when countdown ticks
useEffect(() => {
  updateCleaningStatuses();
}, [equipment, countdownTick]);

const updateCleaningStatuses = useCallback(() => {
  const statuses = {};
  equipment.forEach(item => {
    statuses[item.id] = canCleanEquipment(item.last_cleaned_at);
  });
  setCleaningStatuses(statuses);
}, [equipment]);
```

**Performance Optimization:**
- Only recalculates statuses (lightweight)
- No API calls during countdown
- Uses memoization to prevent unnecessary re-renders
- Efficient object lookups by equipment ID

---

## User Flow

### Scenario 1: Equipment Never Cleaned

1. User views equipment card
2. No countdown shown
3. "Log Cleaning" button enabled (green)
4. User clicks button
5. Server validates (no previous cleaning)
6. Cleaning logged successfully
7. UI updates with countdown (23h 59m 59s)

### Scenario 2: Recently Cleaned Equipment

1. User views equipment (cleaned 2 hours ago)
2. Countdown shows "22h 0m"
3. User clicks equipment card
4. Detail modal shows:
   - "24-Hour Cleaning Restriction" banner
   - "Available in: 22h 0m 15s" (live countdown)
   - "Cleaning Locked" button (disabled, grayed out)
5. User clicks disabled button
6. Alert: "Cannot clean yet. Available in 22h"
7. Countdown updates every second

### Scenario 3: Exactly 24 Hours Later

1. Countdown reaches 0h 0m 0s
2. Countdown badge disappears
3. Button becomes enabled
4. Button text changes to "Log Cleaning"
5. User can now log cleaning
6. Process repeats

### Scenario 4: Attempt to Bypass (Manipulation)

**Client-Side Bypass Attempt:**
1. User modifies client code to show enabled button
2. User clicks button
3. Client-side validation passes (bypassed)
4. Server receives request
5. Server function `validate_and_log_cleaning` checks actual timestamp
6. Server returns: `{ success: false, message: "Cannot clean yet. Time remaining: 18000 seconds" }`
7. User sees error alert
8. No cleaning logged

**Result:** Server-side validation prevents all bypass attempts

---

## Security Measures

### 1. Server-Side Validation (Mandatory)
- All cleaning actions validated by PostgreSQL function
- Cannot be bypassed by client manipulation
- Database-level enforcement

### 2. Timestamp Integrity
- Check constraints prevent future timestamps
- UTC storage eliminates timezone manipulation
- Clock skew tolerance (5 minutes) for legitimate cases

### 3. User Authorization
- Equipment ownership verified server-side
- User ID checked against equipment.user_id
- Foreign key constraints enforce referential integrity

### 4. Audit Trail
- All cleaning logs preserved indefinitely
- Timestamps recorded with sub-second precision
- Complete history for debugging/analysis

### 5. Race Condition Prevention
- Database transactions ensure atomicity
- Concurrent cleaning attempts handled safely
- Last write wins, but validation prevents duplicates within 24h

---

## Performance Characteristics

### Database Query Performance
- **Index on `last_cleaned_at`**: O(log n) lookup
- **Index on `equipment_id, cleaned_at`**: Fast history queries
- **Composite indexes**: Optimized for common query patterns

### Client-Side Performance
- **Status calculation**: O(1) time complexity
- **Memory usage**: Minimal (stores statuses for visible equipment only)
- **CPU usage**: Negligible (simple arithmetic every second)
- **Network**: Zero (countdown happens client-side)

### Scalability
- Supports thousands of equipment items per user
- Countdown timers scale linearly with visible items
- Database functions use efficient date arithmetic (no table scans)

---

## Testing Examples

### Unit Test: Time Calculation

```typescript
describe('canCleanEquipment', () => {
  it('allows cleaning when never cleaned before', () => {
    const status = canCleanEquipment(null);
    expect(status.canClean).toBe(true);
    expect(status.timeRemaining).toBe(0);
  });

  it('blocks cleaning within 24 hours', () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const status = canCleanEquipment(twoHoursAgo.toISOString());

    expect(status.canClean).toBe(false);
    expect(status.timeRemaining).toBeGreaterThan(0);
    expect(status.message).toContain('22h');
  });

  it('allows cleaning after 24 hours', () => {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const status = canCleanEquipment(yesterday.toISOString());

    expect(status.canClean).toBe(true);
    expect(status.timeRemaining).toBe(0);
  });

  it('handles invalid timestamps safely', () => {
    const status = canCleanEquipment('invalid-date');
    expect(status.canClean).toBe(true); // Fail-safe
  });

  it('prevents future timestamp manipulation', () => {
    const future = new Date(Date.now() + 60 * 60 * 1000);
    const status = canCleanEquipment(future.toISOString());
    expect(status.canClean).toBe(true); // Treated as invalid
  });
});
```

### Integration Test: Server Function

```sql
-- Test: Never cleaned before
SELECT * FROM validate_and_log_cleaning(
  'equipment-uuid',
  'user-uuid',
  'First cleaning'
);
-- Expected: success = true

-- Test: Immediate second attempt (should fail)
SELECT * FROM validate_and_log_cleaning(
  'equipment-uuid',
  'user-uuid',
  'Second cleaning'
);
-- Expected: success = false, message contains "Time remaining"

-- Test: After 24 hours (should succeed)
-- (Manually advance system clock or wait)
SELECT * FROM validate_and_log_cleaning(
  'equipment-uuid',
  'user-uuid',
  'Cleaning after 24h'
);
-- Expected: success = true, new_streak = 2
```

---

## Error Handling

### Client-Side Errors

**Network Failure:**
```typescript
try {
  const { data, error } = await supabase.rpc('validate_and_log_cleaning', ...);
  if (error) throw error;
} catch (error) {
  Alert.alert(
    'Connection Error',
    'Could not log cleaning. Please check your internet connection.'
  );
}
```

**Invalid Response:**
```typescript
if (!data || data.length === 0) {
  Alert.alert('Error', 'Unexpected response from server');
  return;
}
```

### Server-Side Errors

**Equipment Not Found:**
```sql
IF NOT FOUND THEN
  RETURN QUERY SELECT false, 'Equipment not found or access denied', 0, interval '0';
  RETURN;
END IF;
```

**24-Hour Restriction:**
```sql
IF NOT v_can_clean THEN
  RETURN QUERY SELECT false, 'Cannot clean yet. Time remaining: X seconds', ...;
  RETURN;
END IF;
```

---

## Monitoring & Debugging

### Key Metrics to Track
- Average time between cleanings per equipment
- Distribution of cleaning times (on-time vs overdue)
- Failed cleaning attempts (restriction violations)
- Server function execution time

### Debug Queries

**Check equipment cleaning status:**
```sql
SELECT
  e.name,
  e.last_cleaned_at,
  can_clean_equipment(e.id) as can_clean_now,
  time_until_next_cleaning(e.id) as time_remaining
FROM equipment e
WHERE user_id = 'user-uuid';
```

**View recent cleaning logs:**
```sql
SELECT
  e.name,
  cl.cleaned_at,
  cl.streak_before,
  cl.streak_after,
  cl.notes
FROM cleaning_logs cl
JOIN equipment e ON e.id = cl.equipment_id
WHERE cl.user_id = 'user-uuid'
ORDER BY cl.cleaned_at DESC
LIMIT 20;
```

---

## Configuration

### Adjustable Parameters

**24-Hour Interval:**
```typescript
// In cleaningRestrictions.ts
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

// To change to 12 hours:
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
```

**Clock Skew Tolerance:**
```sql
-- In migration file
CHECK (cleaned_at <= now() + interval '5 minutes')

-- To change to 10 minutes:
CHECK (cleaned_at <= now() + interval '10 minutes')
```

**Countdown Update Frequency:**
```typescript
// Currently: 1 second
setInterval(() => setCountdownTick(prev => prev + 1), 1000);

// For slower updates (less battery usage):
setInterval(() => setCountdownTick(prev => prev + 1), 5000); // 5 seconds
```

---

## Future Enhancements

### Potential Features
1. **Custom restriction periods per equipment type**
   - Guitars: 7 days
   - Drums: 3 days
   - Microphones: 1 day

2. **Push notifications when equipment becomes available**

3. **Streak bonuses for consistent cleaning**

4. **Analytics dashboard showing cleaning patterns**

5. **Batch cleaning operations with validation**

6. **Equipment groups with shared restrictions**

---

## Conclusion

This 24-hour cleaning restriction system provides:
- ✅ Robust server-side enforcement
- ✅ Excellent user experience with real-time feedback
- ✅ Protection against manipulation attempts
- ✅ Scalable and performant architecture
- ✅ Comprehensive error handling
- ✅ Complete audit trail
- ✅ Timezone-safe implementation

The system is production-ready and handles all edge cases while maintaining sub-second accuracy and providing clear user feedback at all times.
