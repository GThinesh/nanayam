package com.thinesh.math;

import static org.assertj.core.api.Assertions.assertThat;

import com.thinesh.domain.RecurrenceCadence;
import com.thinesh.domain.RecurringTemplate;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class RecurringPlannerTest {

    private static RecurringTemplate template(RecurrenceCadence cadence, int intervalMonths,
                                              LocalDate start, LocalDate end, int dayOfMonth) {
        RecurringTemplate template = new RecurringTemplate();
        template.setId("template");
        template.setCadence(cadence);
        template.setIntervalMonths(intervalMonths);
        template.setStartDate(start);
        template.setEndDate(end);
        template.setDayOfMonth(dayOfMonth);
        template.setActive(true);
        return template;
    }

    @Test
    void monthlyOccurrencesFollowTheStartDay() {
        RecurringTemplate template = template(RecurrenceCadence.MONTHLY, 1,
                LocalDate.of(2026, 1, 15), null, 15);

        assertThat(RecurringPlanner.dueDates(template, LocalDate.of(2026, 4, 15)))
                .containsExactly(
                        LocalDate.of(2026, 1, 15),
                        LocalDate.of(2026, 2, 15),
                        LocalDate.of(2026, 3, 15),
                        LocalDate.of(2026, 4, 15));
    }

    @Test
    void clampsDayOfMonthToShorterMonths() {
        RecurringTemplate template = template(RecurrenceCadence.MONTHLY, 1,
                LocalDate.of(2026, 1, 31), null, 31);

        assertThat(RecurringPlanner.dueDates(template, LocalDate.of(2026, 4, 30)))
                .containsExactly(
                        LocalDate.of(2026, 1, 31),
                        LocalDate.of(2026, 2, 28),
                        LocalDate.of(2026, 3, 31),
                        LocalDate.of(2026, 4, 30));
    }

    @Test
    void quarterlyAndYearlyUseTheirIntervals() {
        RecurringTemplate quarterly = template(RecurrenceCadence.QUARTERLY, 1,
                LocalDate.of(2026, 1, 15), null, 15);
        RecurringTemplate yearly = template(RecurrenceCadence.YEARLY, 1,
                LocalDate.of(2026, 1, 15), null, 15);

        assertThat(RecurringPlanner.dueDates(quarterly, LocalDate.of(2026, 10, 15)))
                .containsExactly(
                        LocalDate.of(2026, 1, 15),
                        LocalDate.of(2026, 4, 15),
                        LocalDate.of(2026, 7, 15),
                        LocalDate.of(2026, 10, 15));
        assertThat(RecurringPlanner.dueDates(yearly, LocalDate.of(2028, 1, 15)))
                .containsExactly(
                        LocalDate.of(2026, 1, 15),
                        LocalDate.of(2027, 1, 15),
                        LocalDate.of(2028, 1, 15));
    }

    @Test
    void everyNMonthsUsesTheConfiguredStep() {
        RecurringTemplate template = template(RecurrenceCadence.EVERY_N_MONTHS, 2,
                LocalDate.of(2026, 1, 10), null, 10);

        assertThat(RecurringPlanner.dueDates(template, LocalDate.of(2026, 5, 10)))
                .containsExactly(
                        LocalDate.of(2026, 1, 10),
                        LocalDate.of(2026, 3, 10),
                        LocalDate.of(2026, 5, 10));
    }

    @Test
    void stopsAtEndDateAndBeforeStart() {
        RecurringTemplate template = template(RecurrenceCadence.MONTHLY, 1,
                LocalDate.of(2026, 1, 15), LocalDate.of(2026, 3, 15), 15);

        assertThat(RecurringPlanner.dueDates(template, LocalDate.of(2026, 12, 31)))
                .containsExactly(
                        LocalDate.of(2026, 1, 15),
                        LocalDate.of(2026, 2, 15),
                        LocalDate.of(2026, 3, 15));
        assertThat(RecurringPlanner.dueDates(template, LocalDate.of(2025, 12, 31))).isEmpty();
    }

    @Test
    void idempotencySkipsAlreadyMaterializedPeriodKeys() {
        RecurringTemplate template = template(RecurrenceCadence.MONTHLY, 1,
                LocalDate.of(2026, 1, 15), null, 15);
        List<LocalDate> due = RecurringPlanner.dueDates(template, LocalDate.of(2026, 3, 15));
        Set<String> existing = Set.of("2026-01-15", "2026-02-15", "2026-03-15");

        assertThat(RecurringPlanner.pendingPeriods(template, LocalDate.of(2026, 3, 15), existing)).isEmpty();

        Set<String> partiallyGenerated = Set.of("2026-01-15");
        assertThat(RecurringPlanner.pendingPeriods(template, LocalDate.of(2026, 3, 15), partiallyGenerated))
                .containsExactly(LocalDate.of(2026, 2, 15), LocalDate.of(2026, 3, 15));
        assertThat(due).hasSize(3);
    }
}
