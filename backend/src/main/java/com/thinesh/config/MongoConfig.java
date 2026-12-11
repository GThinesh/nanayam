package com.thinesh.config;

import com.thinesh.config.convert.BigDecimalToDecimal128Converter;
import com.thinesh.config.convert.Decimal128ToBigDecimalConverter;
import com.thinesh.config.convert.LocalDateToStringConverter;
import com.thinesh.config.convert.StringToLocalDateConverter;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.mongodb.core.convert.MongoCustomConversions;

@Configuration
public class MongoConfig {

    @Bean
    public MongoCustomConversions mongoCustomConversions() {
        return new MongoCustomConversions(List.of(
                new BigDecimalToDecimal128Converter(),
                new Decimal128ToBigDecimalConverter(),
                new LocalDateToStringConverter(),
                new StringToLocalDateConverter()));
    }
}
