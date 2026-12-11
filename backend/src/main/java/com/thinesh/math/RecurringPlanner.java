package com.thinesh.math;

import com.thinesh.domain.RecurringTemplate;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Pure recurrence rules. The first due date is exactly the template startDate;
 * later due dates land on dayOfMonth clamped to the month length, spaced by the
 * cadence interval in whole months.
 */
public final class RecurringPlanner {

    private RecurringPlanner() {
    }

    public static int intervalMonths(RecurringTemplate template) {
        return switch (template.getCadence()) {
            case MONTHLY -> 1;
            case QUARTERLY -> 3;
            case YEARLY -> 12;
            case EVERY_N_MONTHS -> Math.max(1, template.getIntervalMonths());
        };
    }

    public static List<LocalDate> dueDates(RecurringTemplate template, LocalDate through) {
        List<LocalDate> dueDates = new ArrayList<>();
        LocalDate start = template.getStartDate();
        if (start == null || through == null || through.isBefore(start)) {
            return dueDates;
        }
        LocalDate end = template.getEndDate();
        LocalDate limit = end != null && end.isBefore(through) ? end : through;
        int interval = intervalMonths(template);
        int dayOfMonth = template.getDayOfMonth() >= 1 && template.getDayOfMonth() <= 31
                ? template.getDayOfMonth()
                : start.getDayOfMonth();
        LocalDate anchorMonth = start.withDayOfMonth(1);

        for (int index = 0; index < 10_000; index++) {
            LocalDate month = anchorMonth.plusMonths((long) index * interval);
            LocalDate due = index == 0
                    ? start
                    : month.withDayOfMonth(Math.min(dayOfMonth, month.lengthOfMonth()));
            if (due.isAfter(limit)) {
                break;
            }
            if (!due.isBefore(start)) {
                dueDates.add(due);
            }
        }
        return dueDates;
    }

    /** Due dates not yet materialized for this template. */
    public static List<LocalDate> pendingPeriods(RecurringTemplate template, LocalDate through,
                                                 Set<String> existingPeriodKeys) {
        return dueDates(template, through).stream()
                .filter(date -> !existingPeriodKeys.contains(date.toString()))
                .toList();
    }
}
