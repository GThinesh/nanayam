package com.thinesh.math;

import com.thinesh.domain.ExchangeRate;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/** Forward-fill lookup over a list sorted by ascending date. */
public final class ForwardFill {

    private ForwardFill() {
    }

    public static Optional<ExchangeRate> latestAtOrBefore(List<ExchangeRate> sortedAscending, LocalDate date) {
        int low = 0;
        int high = sortedAscending.size() - 1;
        ExchangeRate found = null;
        while (low <= high) {
            int mid = (low + high) >>> 1;
            ExchangeRate candidate = sortedAscending.get(mid);
            if (candidate.getDate().isAfter(date)) {
                high = mid - 1;
            } else {
                found = candidate;
                low = mid + 1;
            }
        }
        return Optional.ofNullable(found);
    }
}
