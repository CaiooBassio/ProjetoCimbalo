import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { calendarDate, localDate, monthGrid } from './dates';
import { color, IconButton, styles } from './ui';

const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' });

export function Calendar({ value, onChange, counts }: {
  value: string; onChange: (date: string) => void; counts?: ReadonlyMap<string, number>;
}) {
  const [view, setView] = useState(() => ({
    selected: value,
    month: calendarDate(value.slice(0, 7) + '-01'),
  }));
  const month = view.selected === value ? view.month : calendarDate(value.slice(0, 7) + '-01');
  const today = localDate();
  function move(amount: number) {
    const next = new Date(month.valueOf());
    next.setUTCMonth(next.getUTCMonth() + amount);
    setView({ selected: value, month: next });
  }

  return <View style={[styles.card, grid.card]}>
    <View style={[styles.row, styles.between]}>
      <IconButton name="chevron-left" label="Mês anterior" onPress={() => move(-1)} />
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={grid.month}>
        {monthFormat.format(month)}
      </Text>
      <IconButton name="chevron-right" label="Próximo mês" onPress={() => move(1)} />
    </View>
    <View style={grid.week}>
      {weekdays.map(day => <Text key={day} style={grid.weekday}>{day}</Text>)}
    </View>
    <View style={grid.days}>
      {monthGrid(month).map((cell, index) => {
        if (!cell) return <View key={index} style={grid.cell} />;
        const { day, iso } = cell;
        const active = iso === value;
        const count = counts?.get(iso) ?? 0;
        return <View key={index} style={grid.cell}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: active }}
            accessibilityLabel={dayFormat.format(calendarDate(iso)) + (count ? ', ' + count + (count === 1 ? ' escala' : ' escalas') : '')}
            onPress={() => { setView({ selected: iso, month }); onChange(iso); }}
            style={({ pressed }) => [grid.day, iso === today && grid.today, active && grid.selected, pressed && styles.dim]}>
            <Text style={[grid.number, active && grid.selectedText]}>{day}</Text>
            {count > 0 && <View style={[grid.dot, active && grid.activeDot]} />}
          </Pressable>
        </View>;
      })}
    </View>
    {!!counts && <Text style={grid.legend}>Os pontos indicam dias com escalas.</Text>}
  </View>;
}

export function agendaDate(date: string) {
  return dayFormat.format(calendarDate(date));
}

const grid = StyleSheet.create({
  card: { paddingHorizontal: 10, gap: 8 },
  month: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: color.deep },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', color: color.muted, fontWeight: '700', fontSize: 12 },
  days: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', minHeight: 45, alignItems: 'center' },
  day: { width: '100%', maxWidth: 46, minHeight: 44, alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, borderWidth: 1, borderColor: 'transparent', paddingBottom: 4 },
  today: { borderColor: color.gold },
  selected: { backgroundColor: color.green, borderColor: color.green },
  number: { color: color.deep, fontSize: 15 },
  selectedText: { color: color.white, fontWeight: '700' },
  dot: { position: 'absolute', bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: color.goldInk },
  activeDot: { backgroundColor: color.gold },
  legend: { color: color.muted, fontSize: 12, textAlign: 'center' },
});
