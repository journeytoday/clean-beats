import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Clock, AlertCircle, CheckCircle } from 'lucide-react-native';

interface Equipment {
  id: string;
  name: string;
  type: string;
  icon: string;
  cleaning_frequency_days: number;
  last_cleaned_at: string | null;
  next_cleaning_due: string;
}

interface ScheduleItem {
  equipment: Equipment;
  date: Date;
  status: 'overdue' | 'today' | 'upcoming';
  daysFromNow: number;
  cleaningType: string;
  duration: string;
  priority: 'high' | 'medium' | 'low';
}

interface ScheduleViewProps {
  equipment: Equipment[];
}

export function ScheduleView({ equipment }: ScheduleViewProps) {
  const getCleaningType = (frequencyDays: number): string => {
    if (frequencyDays <= 1) return 'Daily Maintenance';
    if (frequencyDays <= 7) return 'Weekly Maintenance';
    if (frequencyDays <= 30) return 'Monthly Maintenance';
    if (frequencyDays <= 90) return 'Quarterly Inspection';
    return 'Annual Deep Clean';
  };

  const getDuration = (type: string): string => {
    const durations: Record<string, string> = {
      guitar: '30 min',
      drums: '45 min',
      microphone: '15 min',
      keyboard: '25 min',
      amplifier: '20 min',
      bass: '30 min',
      default: '30 min',
    };
    return durations[type] || durations.default;
  };

  const getPriority = (daysUntil: number): 'high' | 'medium' | 'low' => {
    if (daysUntil < 0) return 'high';
    if (daysUntil <= 2) return 'high';
    if (daysUntil <= 7) return 'medium';
    return 'low';
  };

  const generateSchedule = (): Map<string, ScheduleItem[]> => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const scheduleMap = new Map<string, ScheduleItem[]>();
    const startWindow = new Date(today);
    const endWindow = new Date(today);
    endWindow.setDate(endWindow.getDate() + 14);

    equipment.forEach((item) => {
      if (!item.last_cleaned_at) return;

      const lastCleaned = new Date(item.last_cleaned_at);
      lastCleaned.setHours(0, 0, 0, 0);

      let currentDate = new Date(lastCleaned);

      while (currentDate <= endWindow) {
        const daysFromNow = Math.floor((currentDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

        if (daysFromNow >= 0 && daysFromNow <= 14) {
          let status: 'overdue' | 'today' | 'upcoming' = 'upcoming';
          if (daysFromNow === 0) status = 'today';

          const dateKey = currentDate.toISOString().split('T')[0];

          const scheduleItem: ScheduleItem = {
            equipment: item,
            date: new Date(currentDate),
            status,
            daysFromNow,
            cleaningType: getCleaningType(item.cleaning_frequency_days),
            duration: getDuration(item.type),
            priority: getPriority(daysFromNow),
          };

          if (!scheduleMap.has(dateKey)) {
            scheduleMap.set(dateKey, []);
          }
          scheduleMap.get(dateKey)!.push(scheduleItem);
        }

        currentDate = new Date(currentDate);
        currentDate.setDate(currentDate.getDate() + item.cleaning_frequency_days);
      }

    });

    for (let i = 0; i <= 14; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() + i);
      const dateKey = date.toISOString().split('T')[0];

      if (!scheduleMap.has(dateKey)) {
        scheduleMap.set(dateKey, []);
      }
    }

    return new Map([...scheduleMap.entries()].sort());
  };

  const schedule = generateSchedule();

  const formatDate = (dateStr: string): { weekday: string; date: string; month: string } => {
    const date = new Date(dateStr);
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    return {
      weekday: weekdays[date.getDay()],
      date: date.getDate().toString(),
      month: months[date.getMonth()],
    };
  };

  const isToday = (dateStr: string): boolean => {
    const today = new Date();
    const date = new Date(dateStr);
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  const getPriorityColor = (priority: 'high' | 'medium' | 'low') => {
    switch (priority) {
      case 'high':
        return '#EF4444';
      case 'medium':
        return '#F59E0B';
      case 'low':
        return '#10B981';
    }
  };

  const getStatusIcon = (status: 'overdue' | 'today' | 'upcoming') => {
    switch (status) {
      case 'overdue':
        return <AlertCircle size={16} color="#EF4444" strokeWidth={2} />;
      case 'today':
        return <Clock size={16} color="#F59E0B" strokeWidth={2} />;
      case 'upcoming':
        return <CheckCircle size={16} color="#10B981" strokeWidth={2} />;
    }
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>14-Day Cleaning Schedule</Text>
        <Text style={styles.headerSubtitle}>All upcoming equipment maintenance</Text>
      </View>

      {Array.from(schedule.entries()).map(([dateKey, items]) => {
        const dateInfo = formatDate(dateKey);
        const today = isToday(dateKey);

        return (
          <View key={dateKey} style={styles.daySection}>
            <View style={[styles.dateHeader, today && styles.dateHeaderToday]}>
              <View style={styles.dateInfo}>
                <Text style={[styles.weekday, today && styles.weekdayToday]}>
                  {dateInfo.weekday}
                </Text>
                <View style={styles.dateNumber}>
                  <Text style={[styles.date, today && styles.dateToday]}>{dateInfo.date}</Text>
                  <Text style={[styles.month, today && styles.monthToday]}>{dateInfo.month}</Text>
                </View>
              </View>
              <View style={styles.itemCount}>
                <Text style={[styles.itemCountText, today && styles.itemCountTextToday]}>
                  {items.length} {items.length === 1 ? 'task' : 'tasks'}
                </Text>
              </View>
            </View>

            {items.length === 0 ? (
              <View style={styles.noTasks}>
                <Text style={styles.noTasksText}>No scheduled cleanings</Text>
              </View>
            ) : (
              items.map((item, index) => (
                <View key={`${item.equipment.id}-${index}`} style={styles.taskCard}>
                  <View
                    style={[
                      styles.priorityBar,
                      { backgroundColor: getPriorityColor(item.priority) },
                    ]}
                  />

                  <View style={styles.taskContent}>
                    <View style={styles.taskHeader}>
                      <View style={styles.equipmentInfo}>
                        <Text style={styles.equipmentIcon}>{item.equipment.icon}</Text>
                        <View>
                          <Text style={styles.equipmentName}>{item.equipment.name}</Text>
                          <Text style={styles.equipmentType}>
                            {item.equipment.type.charAt(0).toUpperCase() + item.equipment.type.slice(1)}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.statusBadge}>
                        {getStatusIcon(item.status)}
                      </View>
                    </View>

                    <View style={styles.taskDetails}>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Type:</Text>
                        <Text style={styles.detailValue}>{item.cleaningType}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Duration:</Text>
                        <Text style={styles.detailValue}>{item.duration}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Priority:</Text>
                        <View
                          style={[
                            styles.priorityBadge,
                            { backgroundColor: getPriorityColor(item.priority) + '20' },
                          ]}
                        >
                          <Text
                            style={[
                              styles.priorityText,
                              { color: getPriorityColor(item.priority) },
                            ]}
                          >
                            {item.priority.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {item.equipment.description && (
                      <View style={styles.notesSection}>
                        <Text style={styles.notesLabel}>Notes:</Text>
                        <Text style={styles.notesText}>{item.equipment.description}</Text>
                      </View>
                    )}

                    {item.status === 'overdue' && (
                      <View style={styles.overdueWarning}>
                        <AlertCircle size={14} color="#EF4444" strokeWidth={2} />
                        <Text style={styles.overdueText}>
                          Overdue by {Math.abs(item.daysFromNow)} {Math.abs(item.daysFromNow) === 1 ? 'day' : 'days'}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              ))
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    padding: 20,
    paddingTop: 0,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#9CA3AF',
  },
  daySection: {
    marginBottom: 20,
    paddingHorizontal: 20,
  },
  dateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1F2937',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  dateHeaderToday: {
    backgroundColor: '#7C3AED',
  },
  dateInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  weekday: {
    fontSize: 16,
    fontWeight: '600',
    color: '#D1D5DB',
    minWidth: 80,
  },
  weekdayToday: {
    color: '#FFFFFF',
  },
  dateNumber: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  date: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dateToday: {
    color: '#FFFFFF',
  },
  month: {
    fontSize: 14,
    color: '#9CA3AF',
  },
  monthToday: {
    color: '#E9D5FF',
  },
  itemCount: {
    backgroundColor: '#374151',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  itemCountText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D1D5DB',
  },
  itemCountTextToday: {
    color: '#FFFFFF',
    backgroundColor: '#6D28D9',
  },
  noTasks: {
    backgroundColor: '#1F2937',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
  },
  noTasksText: {
    fontSize: 14,
    color: '#6B7280',
    fontStyle: 'italic',
  },
  taskCard: {
    backgroundColor: '#1F2937',
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  priorityBar: {
    width: 4,
  },
  taskContent: {
    flex: 1,
    padding: 16,
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  equipmentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  equipmentIcon: {
    fontSize: 32,
  },
  equipmentName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  equipmentType: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 2,
  },
  statusBadge: {
    padding: 4,
  },
  taskDetails: {
    gap: 8,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailLabel: {
    fontSize: 14,
    color: '#9CA3AF',
    minWidth: 70,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#FFFFFF',
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  priorityText: {
    fontSize: 12,
    fontWeight: '700',
  },
  notesSection: {
    backgroundColor: '#111827',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  notesLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9CA3AF',
    marginBottom: 4,
  },
  notesText: {
    fontSize: 13,
    color: '#D1D5DB',
    lineHeight: 18,
  },
  overdueWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#7F1D1D',
    padding: 10,
    borderRadius: 8,
    marginTop: 12,
  },
  overdueText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FCA5A5',
  },
});
