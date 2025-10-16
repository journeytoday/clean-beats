import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from 'react-native';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';

interface Equipment {
  id: string;
  name: string;
  type: string;
  icon: string;
  cleaning_frequency_days: number;
  last_cleaned_at: string | null;
  next_cleaning_due: string;
}

interface CalendarDay {
  date: Date;
  cleanings: Array<{
    equipment: Equipment;
    category: string;
    frequency: string;
  }>;
}

interface AnnualCalendarViewProps {
  equipment: Equipment[];
}

const EQUIPMENT_COLORS: Record<string, string> = {
  guitar: '#EF4444',
  bass: '#F97316',
  drums: '#F59E0B',
  keyboard: '#84CC16',
  microphone: '#06B6D4',
  amplifier: '#8B5CF6',
  pedal: '#EC4899',
  default: '#6B7280',
};

const FREQUENCY_COLORS: Record<string, string> = {
  daily: '#DC2626',
  weekly: '#EA580C',
  monthly: '#0891B2',
  quarterly: '#7C3AED',
  annual: '#059669',
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DAY_NAMES = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function AnnualCalendarView({ equipment }: AnnualCalendarViewProps) {
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  const getFrequencyCategory = (days: number): string => {
    if (days <= 1) return 'daily';
    if (days <= 7) return 'weekly';
    if (days <= 30) return 'monthly';
    if (days <= 90) return 'quarterly';
    return 'annual';
  };

  const getMaintenanceCategory = (type: string): string => {
    const categories: Record<string, string> = {
      guitar: 'String Instruments',
      bass: 'String Instruments',
      drums: 'Percussion',
      keyboard: 'Keys',
      microphone: 'Audio',
      amplifier: 'Electronics',
      pedal: 'Electronics',
    };
    return categories[type] || 'General';
  };

  const generateAnnualCalendar = (): Map<string, CalendarDay> => {
    const calendarMap = new Map<string, CalendarDay>();

    for (let month = 0; month < 12; month++) {
      const daysInMonth = new Date(currentYear, month + 1, 0).getDate();

      for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(currentYear, month, day);
        const dateKey = date.toISOString().split('T')[0];

        calendarMap.set(dateKey, {
          date,
          cleanings: [],
        });
      }
    }

    equipment.forEach((item) => {
      if (!item.last_cleaned_at) return;

      const lastCleaned = new Date(item.last_cleaned_at);
      lastCleaned.setHours(0, 0, 0, 0);

      const yearStart = new Date(currentYear, 0, 1);
      const yearEnd = new Date(currentYear, 11, 31);

      let currentDate = new Date(lastCleaned);

      if (currentDate < yearStart) {
        const daysDiff = Math.floor((yearStart.getTime() - currentDate.getTime()) / (1000 * 60 * 60 * 24));
        const cyclesMissed = Math.ceil(daysDiff / item.cleaning_frequency_days);
        currentDate.setDate(currentDate.getDate() + (cyclesMissed * item.cleaning_frequency_days));
      }

      while (currentDate <= yearEnd) {
        if (currentDate >= yearStart) {
          const dateKey = currentDate.toISOString().split('T')[0];
          const dayData = calendarMap.get(dateKey);

          if (dayData) {
            dayData.cleanings.push({
              equipment: item,
              category: getMaintenanceCategory(item.type),
              frequency: getFrequencyCategory(item.cleaning_frequency_days),
            });
          }
        }

        currentDate = new Date(currentDate);
        currentDate.setDate(currentDate.getDate() + item.cleaning_frequency_days);
      }
    });

    return calendarMap;
  };

  const calendar = generateAnnualCalendar();

  const getMonthData = (month: number) => {
    const firstDay = new Date(currentYear, month, 1).getDay();
    const daysInMonth = new Date(currentYear, month + 1, 0).getDate();
    const days: (CalendarDay | null)[] = [];

    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(currentYear, month, day);
      const dateKey = date.toISOString().split('T')[0];
      days.push(calendar.get(dateKey) || { date, cleanings: [] });
    }

    return days;
  };

  const getMonthSummary = (month: number) => {
    let total = 0;
    const daysInMonth = new Date(currentYear, month + 1, 0).getDate();

    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(currentYear, month, day);
      const dateKey = date.toISOString().split('T')[0];
      const dayData = calendar.get(dateKey);
      if (dayData) {
        total += dayData.cleanings.length;
      }
    }

    return total;
  };

  const getDayColor = (day: CalendarDay | null): string => {
    if (!day || day.cleanings.length === 0) return '#1F2937';

    const frequencies = day.cleanings.map((c) => c.frequency);

    if (frequencies.includes('daily')) return FREQUENCY_COLORS.daily;
    if (frequencies.includes('weekly')) return FREQUENCY_COLORS.weekly;
    if (frequencies.includes('monthly')) return FREQUENCY_COLORS.monthly;
    if (frequencies.includes('quarterly')) return FREQUENCY_COLORS.quarterly;
    return FREQUENCY_COLORS.annual;
  };

  const handleDayPress = (day: CalendarDay | null) => {
    if (!day || day.cleanings.length === 0) return;

    setSelectedDate(day.date.toISOString().split('T')[0]);
    setShowDetailModal(true);
  };

  const getSelectedDateData = (): CalendarDay | null => {
    if (!selectedDate) return null;
    return calendar.get(selectedDate) || null;
  };

  const isToday = (date: Date): boolean => {
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.yearSelector}>
          <TouchableOpacity
            onPress={() => setCurrentYear(currentYear - 1)}
            style={styles.yearButton}
          >
            <ChevronLeft size={24} color="#FFFFFF" strokeWidth={2} />
          </TouchableOpacity>
          <Text style={styles.yearText}>{currentYear}</Text>
          <TouchableOpacity
            onPress={() => setCurrentYear(currentYear + 1)}
            style={styles.yearButton}
          >
            <ChevronRight size={24} color="#FFFFFF" strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.monthsGrid}>
          {MONTH_NAMES.map((monthName, monthIndex) => {
            const monthData = getMonthData(monthIndex);
            const totalCleanings = getMonthSummary(monthIndex);

            return (
              <View key={monthIndex} style={styles.monthCard}>
                <View style={styles.monthHeader}>
                  <Text style={styles.monthName}>{monthName}</Text>
                  <View style={styles.monthBadge}>
                    <Text style={styles.monthBadgeText}>{totalCleanings}</Text>
                  </View>
                </View>

                <View style={styles.weekDays}>
                  {DAY_NAMES.map((day) => (
                    <Text key={day} style={styles.weekDay}>
                      {day}
                    </Text>
                  ))}
                </View>

                <View style={styles.daysGrid}>
                  {monthData.map((day, index) => {
                    if (!day) {
                      return <View key={`empty-${index}`} style={styles.emptyDay} />;
                    }

                    const backgroundColor = getDayColor(day);
                    const hasCleanings = day.cleanings.length > 0;
                    const today = isToday(day.date);

                    return (
                      <TouchableOpacity
                        key={index}
                        style={[
                          styles.dayCell,
                          { backgroundColor },
                          today && styles.todayCell,
                        ]}
                        onPress={() => handleDayPress(day)}
                        disabled={!hasCleanings}
                      >
                        <Text
                          style={[
                            styles.dayNumber,
                            hasCleanings && styles.dayNumberActive,
                            today && styles.dayNumberToday,
                          ]}
                        >
                          {day.date.getDate()}
                        </Text>
                        {hasCleanings && day.cleanings.length > 1 && (
                          <View style={styles.countBadge}>
                            <Text style={styles.countBadgeText}>{day.cleanings.length}</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.legend}>
          <Text style={styles.legendTitle}>Legend</Text>

          <Text style={styles.legendSection}>Cleaning Frequency</Text>
          <View style={styles.legendItems}>
            {Object.entries(FREQUENCY_COLORS).map(([freq, color]) => (
              <View key={freq} style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: color }]} />
                <Text style={styles.legendText}>
                  {freq.charAt(0).toUpperCase() + freq.slice(1)}
                </Text>
              </View>
            ))}
          </View>

          <Text style={styles.legendSection}>Equipment Type</Text>
          <View style={styles.legendItems}>
            {Object.entries(EQUIPMENT_COLORS)
              .filter(([type]) => type !== 'default')
              .map(([type, color]) => (
                <View key={type} style={styles.legendItem}>
                  <View style={[styles.legendColor, { backgroundColor: color }]} />
                  <Text style={styles.legendText}>
                    {type.charAt(0).toUpperCase() + type.slice(1)}
                  </Text>
                </View>
              ))}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={showDetailModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDetailModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedDate &&
                  new Date(selectedDate).toLocaleDateString('en-US', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
              </Text>
              <TouchableOpacity onPress={() => setShowDetailModal(false)}>
                <X size={24} color="#9CA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {getSelectedDateData()?.cleanings.map((cleaning, index) => (
                <View key={index} style={styles.cleaningDetail}>
                  <Text style={styles.cleaningIcon}>{cleaning.equipment.icon}</Text>
                  <View style={styles.cleaningInfo}>
                    <Text style={styles.cleaningName}>{cleaning.equipment.name}</Text>
                    <Text style={styles.cleaningType}>{cleaning.equipment.type}</Text>
                    <View style={styles.cleaningMeta}>
                      <View
                        style={[
                          styles.cleaningBadge,
                          { backgroundColor: FREQUENCY_COLORS[cleaning.frequency] + '20' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.cleaningBadgeText,
                            { color: FREQUENCY_COLORS[cleaning.frequency] },
                          ]}
                        >
                          {cleaning.frequency}
                        </Text>
                      </View>
                      <View style={styles.cleaningBadge}>
                        <Text style={styles.cleaningBadgeText}>{cleaning.category}</Text>
                      </View>
                    </View>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  yearSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  yearButton: {
    padding: 8,
    backgroundColor: '#1F2937',
    borderRadius: 8,
  },
  yearText: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  monthsGrid: {
    paddingHorizontal: 20,
    gap: 16,
  },
  monthCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  monthName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  monthBadge: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  monthBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  weekDays: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekDay: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  emptyDay: {
    width: '14.28%',
    aspectRatio: 1,
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    position: 'relative',
    margin: 1,
  },
  todayCell: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  dayNumber: {
    fontSize: 11,
    fontWeight: '500',
    color: '#6B7280',
  },
  dayNumberActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  dayNumberToday: {
    color: '#FFFFFF',
  },
  countBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#000000',
    borderRadius: 8,
    minWidth: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  countBadgeText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  legend: {
    backgroundColor: '#1F2937',
    marginHorizontal: 20,
    borderRadius: 16,
    padding: 16,
    marginTop: 8,
    marginBottom: 100,
  },
  legendTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 16,
  },
  legendSection: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D1D5DB',
    marginTop: 12,
    marginBottom: 8,
  },
  legendItems: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendColor: {
    width: 16,
    height: 16,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 13,
    color: '#9CA3AF',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1F2937',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    flex: 1,
  },
  modalBody: {
    padding: 20,
  },
  cleaningDetail: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#111827',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  cleaningIcon: {
    fontSize: 32,
  },
  cleaningInfo: {
    flex: 1,
  },
  cleaningName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  cleaningType: {
    fontSize: 13,
    color: '#9CA3AF',
    marginBottom: 8,
    textTransform: 'capitalize',
  },
  cleaningMeta: {
    flexDirection: 'row',
    gap: 8,
  },
  cleaningBadge: {
    backgroundColor: '#374151',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  cleaningBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9CA3AF',
    textTransform: 'capitalize',
  },
});
