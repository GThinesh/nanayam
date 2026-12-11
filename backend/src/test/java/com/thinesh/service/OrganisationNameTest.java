package com.thinesh.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class OrganisationNameTest {

    @Test
    void displayTrimsAndCollapsesInternalWhitespace() {
        assertThat(OrganisationName.display("  Commercial   Bank \t AB ")).isEqualTo("Commercial Bank AB");
    }

    @Test
    void displayTreatsBlankAsAbsent() {
        assertThat(OrganisationName.display(null)).isNull();
        assertThat(OrganisationName.display("   ")).isNull();
    }

    @Test
    void keyCaseFoldsAndCollapses() {
        assertThat(OrganisationName.key("  SWED  Bank ")).isEqualTo("swed bank");
        assertThat(OrganisationName.key("   ")).isNull();
    }
}
