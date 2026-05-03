import React from "react";
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  addMonths, 
  subMonths,
  isToday
} from "date-fns";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";

interface CalendarViewProps {
  appointments: any[];
  busySlots?: any[];
  availabilitySlots?: any[];
  onDateSelect?: (date: Date) => void;
  selectedDate?: Date;
  userRole: string | null;
}

export default function CalendarView({ 
  appointments, 
  busySlots = [], 
  availabilitySlots = [],
  onDateSelect, 
  selectedDate,
  userRole 
}: CalendarViewProps) {
  const [currentMonth, setCurrentMonth] = React.useState(new Date());

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const calendarDays = eachDayOfInterval({
    start: startDate,
    end: endDate,
  });

  const nextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
  const prevMonth = () => setCurrentMonth(subMonths(currentMonth, 1));

  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-6 border-b border-gray-50">
        <h2 className="text-xl font-bold text-gray-900">
          {format(currentMonth, "MMMM yyyy")}
        </h2>
        <div className="flex gap-2">
          <button
            onClick={prevMonth}
            className="p-2 hover:bg-gray-50 rounded-xl transition-colors"
          >
            <ChevronLeft className="w-5 h-5 text-gray-600" />
          </button>
          <button
            onClick={nextMonth}
            className="p-2 hover:bg-gray-50 rounded-xl transition-colors"
          >
            <ChevronRight className="w-5 h-5 text-gray-600" />
          </button>
        </div>
      </div>

      {/* Days Header */}
      <div className="grid grid-cols-7 bg-gray-50/50">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <div key={day} className="py-3 text-center text-xs font-bold text-gray-400 uppercase tracking-widest">
            {day}
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-7">
        {calendarDays.map((day, idx) => {
          const dayAppointments = appointments.filter(app => 
            app.startTime?.toDate && isSameDay(app.startTime.toDate(), day)
          );
          const dayBusySlots = busySlots.filter(slot => 
            slot.startTime?.toDate && isSameDay(slot.startTime.toDate(), day)
          );
          const dayAvailability = availabilitySlots.filter(slot => 
            slot.startTime?.toDate && isSameDay(slot.startTime.toDate(), day) && slot.status === "open"
          );

          const isCurrentMonth = isSameMonth(day, monthStart);
          const isSelected = selectedDate && isSameDay(day, selectedDate);
          const isTodayDate = isToday(day);

          return (
            <div
              key={day.toString()}
              onClick={() => onDateSelect?.(day)}
              className={`min-h-[120px] p-2 border-b border-r border-gray-50 transition-all cursor-pointer hover:bg-blue-50/30 ${
                !isCurrentMonth ? "bg-gray-50/30" : ""
              } ${isSelected ? "bg-blue-50/50 ring-2 ring-inset ring-blue-500/20" : ""}`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className={`text-sm font-bold ${
                  isTodayDate ? "w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center" : 
                  isCurrentMonth ? "text-gray-900" : "text-gray-300"
                }`}>
                  {format(day, "d")}
                </span>
                {(dayAppointments.length > 0 || dayBusySlots.length > 0 || dayAvailability.length > 0) && (
                  <span className="flex h-2 w-2 rounded-full bg-blue-600" />
                )}
              </div>

              <div className="space-y-1">
                {dayAppointments.slice(0, 2).map((app, i) => (
                  <div 
                    key={app.id || i} 
                    className="text-[10px] p-1 bg-blue-100 text-blue-700 rounded-md truncate font-medium flex items-center gap-1"
                  >
                    <Clock className="w-2 h-2" />
                    {app.startTime?.toDate ? format(app.startTime.toDate(), "HH:mm") : "..."}
                  </div>
                ))}
                {dayAvailability.slice(0, 2).map((slot, i) => (
                  <div 
                    key={i} 
                    className="text-[10px] p-1 bg-green-100 text-green-700 rounded-md truncate font-medium flex items-center gap-1"
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-green-400" />
                    {slot.startTime?.toDate ? format(slot.startTime.toDate(), "HH:mm") : "Free"}
                  </div>
                ))}
                {userRole === "patient" && dayBusySlots.slice(0, 2).map((slot, i) => (
                  <div 
                    key={i} 
                    className="text-[10px] p-1 bg-red-50 text-red-600 rounded-md truncate font-medium flex items-center gap-1"
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-red-400" />
                    Busy
                  </div>
                ))}
                {(dayAppointments.length + dayAvailability.length + (userRole === "patient" ? dayBusySlots.length : 0) > 4) && (
                  <div className="text-[9px] text-gray-400 text-center font-bold">
                    + more
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
