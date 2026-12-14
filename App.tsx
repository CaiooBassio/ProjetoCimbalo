import { useEffect, useState } from 'react';
import { Alert, AppState, Linking, Pressable, RefreshControl, ScrollView, Share, StatusBar, StyleSheet, Text, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AuthScreen } from './src/auth';
import { agendaDate, Calendar } from './src/calendar';
import { backend, readGroup, readGroups, unwrap } from './src/data';
import type { Group, GroupData, Instrument, Member, Schedule, Song } from './src/data';
import { InstrumentCatalog } from './src/instrument-catalog';
import { dateLabel, localDate, periodLabel, periods } from './src/dates';
import type { Period } from './src/dates';
import { exampleData, exampleGroup } from './src/example';
import { GroupForm, ProfileForm, ScheduleForm, selectedSongs, Sheet, SongForm, validReference } from './src/forms';
import { pdfTypes, removeUnusedPdfs } from './src/pdfs';
import { SongPdf } from './src/song-pdf';
import { Button, color, Icon, IconButton, Loading, Message, serif, styles, Title } from './src/ui';
import type { IconName } from './src/ui';

const tabs = [
  { key: 'home', label: 'Início', icon: 'home' },
  { key: 'songs', label: 'Músicas', icon: 'music' },
  { key: 'members', label: 'Integrantes', icon: 'users' },
  { key: 'schedules', label: 'Escalas', icon: 'calendar' },
] as const;
type Tab = typeof tabs[number]['key'];
const roleLabels = { leader: 'Liderança', member: 'Membro', observer: 'Observador' } as const;

type RepertoirePosition = { schedule: Schedule; index: number };
type Panel = { type: 'groups' | 'create' | 'join' | 'invite' | 'profile' | 'instruments' }
  | { type: 'memberRole'; userId: string }
  | { type: 'song' | 'editSong'; song?: Song; repertoire?: RepertoirePosition }
  | { type: 'songPdf'; song: Song; path: string; label: string; repertoire?: RepertoirePosition }
  | { type: 'schedule'; schedule: Schedule }
  | { type: 'editSchedule'; schedule?: Schedule; date?: string; period?: Period };

function ScheduleCard({ schedule, minister, assigned, isMinister, open }: { schedule: Schedule; minister?: string; assigned?: boolean; isMinister?: boolean; open: () => void }) {
  const statusColor = assigned ? color.green : '#A52A32';
  const [year, month, day] = schedule.service_date.split('-');
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(Number(year), Number(month) - 1, 1))).replace('.', '');
  return <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => [styles.card, styles.row, assigned !== undefined && { borderColor: statusColor, borderWidth: 2 }, pressed && styles.dim]}>
    <View style={visual.date}>
      <Text style={visual.dateDay}>{day}</Text>
      <Text style={visual.dateMonth}>{label}</Text>
    </View>
    <View style={styles.fill}>
      <Text style={visual.itemTitle}>{schedule.title}</Text>
      {assigned !== undefined && <Text style={[visual.assignment, { color: statusColor }]}>
        {assigned ? 'Você está escalado' : 'Não está escalado'}
      </Text>}
      <Message>{periodLabel(schedule.service_period)} · {schedule.schedule_songs.length} músicas · {schedule.schedule_members.length} integrantes</Message>
      {isMinister ? <Text style={visual.ministerBadge}>Você é o ministrante</Text>
        : <Text style={visual.minister}>{minister ? 'Ministrante · ' + minister : 'Ministrante a definir'}</Text>}
    </View>
    <Icon name="chevron-right" size={18} />
  </Pressable>;
}

function Item({ icon, title, description, badge, open }: {
  icon: IconName; title: string; description?: string; badge?: string; open?: () => void;
}) {
  const content = <>
    <View style={visual.itemIcon}><Icon name={icon} size={18} /></View>
    <View style={styles.fill}><Text style={visual.itemTitle}>{title}</Text>{description && <Message>{description}</Message>}</View>
    {badge && <Text style={visual.badge}>{badge}</Text>}
    {open && <Icon name="chevron-right" size={18} />}
  </>;
  return open
    ? <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => [styles.card, styles.row, pressed && styles.dim]}>{content}</Pressable>
    : <View style={[styles.card, styles.row]}>{content}</View>;
}

function MemberRoleForm({ group, member, save }: {
  group: Group; member: Member; save: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const [role, setRole] = useState(member.role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await save(async () => unwrap(await backend!.rpc('set_worship_member_role', {
        target_group: group.id, target_user: member.user_id, new_role: role,
      })));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {(Object.keys(roleLabels) as Group['role'][]).map(option =>
      <Button key={option} label={roleLabels[option]} secondary={role !== option}
        disabled={busy} onPress={() => setRole(option)} />)}
    {!!error && <Message error>{error}</Message>}
    <Button label={busy ? 'Salvando…' : 'Salvar perfil'} disabled={busy || role === member.role} onPress={submit} />
  </>;
}

function Invite({ group }: { group: Group }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function generate() {
    setBusy(true);
    setError('');
    try { setCode(unwrap(await backend!.rpc('issue_numeric_worship_invite', { target_group: group.id }))); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  return <>
    <Message>O mesmo código pode ser usado por vários integrantes durante sete dias.</Message>
    {!!code && <View style={styles.card}><Text selectable style={styles.label}>{code}</Text></View>}
    {!!error && <Message error>{error}</Message>}
    {!code && <Button label={busy ? 'Gerando…' : 'Gerar código'} onPress={generate} disabled={busy} />}
    {!!code && <Button label="Compartilhar convite" icon="share-2" onPress={() => {
      Share.share({ message: 'Entre no grupo ' + group.name + ' no app Címbalo usando este código: ' + code })
        .catch(failure => setError(failure.message));
    }} />}
  </>;
}

function Workspace({ session, demo, exitDemo }: { session: Session | null; demo: boolean; exitDemo: () => void }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState('');
  const [loaded, setLoaded] = useState<{ id: string; data: GroupData }>();
  const [tab, setTab] = useState<Tab>('home');
  const [selectedDate, setSelectedDate] = useState(() => demo ? exampleData.schedules[0].service_date : localDate());
  const [panel, setPanel] = useState<Panel>();
  const [revision, setRevision] = useState(0);
  const [groupError, setGroupError] = useState('');
  const [dataError, setDataError] = useState('');
  const [initial, setInitial] = useState(!demo);
  const [refreshing, setRefreshing] = useState(false);
  const userId = session?.user.id;
  const group = demo ? exampleGroup : groups.find(item => item.id === groupId);
  const data = demo ? exampleData : loaded && loaded.id === group?.id ? loaded.data : undefined;
  const ownMember = data?.members.find(member => member.user_id === userId);
  const canManageSchedules = !demo && !!group && group.role !== 'observer';
  const isLeader = canManageSchedules && group.role === 'leader';

  useEffect(() => {
    if (!userId || demo) return;
    let active = true;
    readGroups(userId).then(result => {
      if (!active) return;
      setGroups(result);
      setGroupId(current => result.some(item => item.id === current) ? current : result[0]?.id ?? '');
      setGroupError('');
    }).catch(failure => { if (active) setGroupError(failure.message); })
      .finally(() => { if (active) setInitial(false); });
    return () => { active = false; };
  }, [userId, demo, revision]);

  useEffect(() => {
    if (!groupId || demo) return;
    let active = true;
    setDataError('');
    readGroup(groupId).then(result => {
      if (active) setLoaded({ id: groupId, data: result });
    }).catch(failure => { if (active) setDataError(failure.message); })
      .finally(() => { if (active) setRefreshing(false); });
    return () => { active = false; };
  }, [groupId, demo, revision]);

  function selectGroup(id: string) {
    setGroupId(id);
    setTab('home');
    setSelectedDate(localDate());
    setPanel(undefined);
    setDataError('');
  }

  async function saveGroup(action: () => Promise<string>) {
    const id = await action();
    setGroups(await readGroups(userId!));
    selectGroup(id);
  }

  function saveCatalogEntry(instrument: Instrument) {
    setLoaded(previous => {
      if (!previous || previous.id !== groupId) return previous;
      const instruments = [...previous.data.instruments.filter(item => item.id !== instrument.id), instrument]
        .sort((first, second) => first.name.localeCompare(second.name, 'pt-BR'));
      return { ...previous, data: { ...previous.data, instruments } };
    });
    setRevision(current => current + 1);
  }

  async function save(action: () => Promise<unknown>) {
    await action();
    setPanel(undefined);
    setRevision(current => current + 1);
  }

  function remove(kind: 'songs' | 'schedules', id: string) {
    const name = kind === 'songs' ? 'a música' : 'a escala';
    Alert.alert('Excluir ' + name + '?', 'Esta ação é permanente.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => {
        save(async () => {
          if (kind === 'songs') {
            const deleted = unwrap(await backend!.from('songs').delete().eq('group_id', group!.id).eq('id', id)
              .select('lyrics_pdf_path,chords_pdf_path').single());
            await removeUnusedPdfs(deleted?.lyrics_pdf_path, deleted?.chords_pdf_path);
          } else {
            unwrap(await backend!.from('schedules').delete().eq('group_id', group!.id).eq('id', id).select('id').single());
          }
        })
          .catch(failure => Alert.alert('Não foi possível excluir', failure.message.includes('schedule_songs')
            ? 'Remova a música das escalas em que ela aparece e tente novamente.' : failure.message));
      } },
    ]);
  }

  function exit() {
    if (demo) { exitDemo(); return; }
    backend!.auth.signOut().then(result => {
      if (result.error) Alert.alert('Não foi possível sair', result.error.message);
    }).catch(failure => Alert.alert('Não foi possível sair', failure.message));
  }

  const roleMember = panel?.type === 'memberRole'
    ? data?.members.find(member => member.user_id === panel.userId) : undefined;
  const song = panel && 'song' in panel ? panel.song : undefined;
  const repertoire = panel && 'repertoire' in panel ? panel.repertoire : undefined;
  const chordSequence = (repertoire
    ? selectedSongs(repertoire.schedule).map(id => data?.songs.find(entry => entry.id === id))
    : data?.songs ?? []).flatMap((entry, index) =>
      entry?.chords_pdf_path ? [{ song: entry, path: entry.chords_pdf_path, index }] : []);
  const chordIndex = panel?.type === 'songPdf' && panel.label === 'Cifra'
    ? chordSequence.findIndex(entry => repertoire ? entry.index === repertoire.index : entry.song.id === panel.song.id)
    : -1;

  function moveChord(offset: number) {
    const entry = chordSequence[chordIndex + offset];
    if (!entry) return;
    setPanel({ type: 'songPdf', song: entry.song, path: entry.path, label: 'Cifra',
      repertoire: repertoire && { ...repertoire, index: entry.index } });
  }

  const schedule = panel && 'schedule' in panel ? panel.schedule : undefined;
  const homeUserId = demo ? '3' : userId;
  const homeName = demo ? data?.members.find(member => member.user_id === homeUserId)?.name : ownMember?.name;
  const today = localDate();
  const upcoming = data?.schedules.filter(event => event.service_date >= today).sort((a, b) =>
    a.service_date.localeCompare(b.service_date) ||
    periods.findIndex(period => period.value === a.service_period) -
      periods.findIndex(period => period.value === b.service_period)) ?? [];
  const isAssigned = (event: Schedule) => !!homeUserId &&
    (event.minister_user_id === homeUserId || event.schedule_members.some(member => member.user_id === homeUserId));
  const next = upcoming[0];
  const nextAssigned = upcoming.find(isAssigned);
  const scheduleCounts = new Map<string, number>();
  for (const entry of data?.schedules ?? []) {
    scheduleCounts.set(entry.service_date, (scheduleCounts.get(entry.service_date) ?? 0) + 1);
  }
  const dailySchedules = data?.schedules.filter(entry => entry.service_date === selectedDate) ?? [];
  const memberNames = new Map(data?.members.map(member => [member.user_id, member.name]));
  const close = () => setPanel(undefined);

  return <SafeAreaView style={styles.screen}>
    <View style={visual.top}>
      <View style={visual.topInner}>
        <View style={styles.row}>
          <View style={visual.mark}><Icon name="music" tint={color.gold} size={19} /></View>
          <Text style={visual.brand}>Címbalo</Text>
        </View>
        <IconButton name={demo ? 'log-out' : 'settings'} label={demo ? 'Sair da demonstração' : 'Gerenciar grupos e conta'}
          onPress={demo ? exit : () => setPanel({ type: 'groups' })} />
      </View>
    </View>
    <ScrollView key={tab + (group?.id ?? '')} contentContainerStyle={styles.content}
      refreshControl={group && !demo ? <RefreshControl refreshing={refreshing} onRefresh={() => {
        setRefreshing(true); setRevision(current => current + 1);
      }} tintColor={color.green} /> : undefined}>
      {demo && <Text style={visual.demo}>Demonstração · dados ilustrativos</Text>}
      {!!groupError && <>
        <Message error>{groupError}</Message>
        <Button label="Tentar novamente" secondary onPress={() => setRevision(current => current + 1)} />
      </>}
      {initial ? <Loading /> : !group && !groupError ? <>
        <Title>Seu grupo de louvor</Title>
        <Message>Crie um grupo para liderar ou use um código recebido para se cadastrar como integrante.</Message>
        <Button label="Criar grupo" icon="plus" onPress={() => setPanel({ type: 'create' })} />
        <Button label="Entrar com convite" secondary icon="key" onPress={() => setPanel({ type: 'join' })} />
      </> : null}
      {!!dataError && <>
        <Message error>{dataError}</Message>
        <Button label="Recarregar grupo" secondary onPress={() => setRevision(current => current + 1)} />
      </>}
      {group && !data && !dataError && <Loading />}
      {group && data && tab === 'home' && <>
        <View style={visual.hero}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={visual.orbitOuter}>
            <View style={visual.orbitInner} />
            <Icon name="music" size={72} tint="#896F47" />
          </View>
          <Text style={visual.heroName}>{group.name}</Text>
          <Text accessibilityRole="header" style={visual.heroTitle}>Olá{homeName ? ', ' + homeName : ''}!</Text>
        </View>
        <View style={[styles.row, styles.between]}>
          <Text style={styles.section}>Próxima programação do grupo</Text>
          {canManageSchedules && <IconButton name="plus" label="Nova escala" onPress={() => setPanel({ type: 'editSchedule' })} />}
        </View>
        {next ? <ScheduleCard schedule={next} assigned={isAssigned(next)} isMinister={next.minister_user_id === homeUserId} minister={memberNames.get(next.minister_user_id ?? '')}
          open={() => setPanel({ type: 'schedule', schedule: next })} />
          : <View style={styles.card}><Message>Nenhuma celebração agendada.</Message></View>}
        {next && !isAssigned(next) && <>
          <Text style={styles.section}>Sua próxima escala</Text>
          {nextAssigned ? <ScheduleCard schedule={nextAssigned} assigned isMinister={nextAssigned.minister_user_id === homeUserId}
            minister={memberNames.get(nextAssigned.minister_user_id ?? '')}
            open={() => setPanel({ type: 'schedule', schedule: nextAssigned })} />
            : <View style={styles.card}><Message>Você ainda não está escalado para outra programação.</Message></View>}
        </>}
        <View style={visual.metrics}>
          {([
            ['songs', 'music', data.songs.length, 'Músicas'],
            ['members', 'users', data.members.length, 'Integrantes'],
            ['schedules', 'calendar', data.schedules.length, 'Escalas'],
          ] as const).map(([key, icon, count, label]) => <Pressable key={key} accessibilityRole="button"
            accessibilityLabel={label + ': ' + count} onPress={() => setTab(key)}
            style={({ pressed }) => [visual.metric, pressed && styles.dim]}>
            <Icon name={icon} size={17} tint={color.goldInk} />
            <Text style={visual.metricCount}>{count}</Text><Text style={visual.metricText}>{label}</Text>
          </Pressable>)}
        </View>
      </>}
      {group && data && tab === 'songs' && <>
        <View style={[styles.row, styles.between]}><Title>Músicas</Title>
          {isLeader && <IconButton name="plus" label="Nova música" onPress={() => setPanel({ type: 'editSong' })} />}
        </View>
        {!data.songs.length && <Message>O repertório ainda está vazio.</Message>}
        {data.songs.map(entry => <Item key={entry.id} icon="music" title={entry.title} description={entry.artist}
          badge={entry.musical_key} open={() => setPanel({ type: 'song', song: entry })} />)}
      </>}
      {group && data && tab === 'members' && <>
        <View style={[styles.row, styles.between]}><Title>Integrantes</Title>
          {isLeader && <IconButton name="user-plus" label="Convidar integrante" onPress={() => setPanel({ type: 'invite' })} />}
        </View>
        {isLeader && <Button label="Instrumentos e funções" icon="music" secondary
          onPress={() => setPanel({ type: 'instruments' })} />}
        {data.members.map(member => <Item key={member.user_id} icon="user" title={member.name}
          badge={roleLabels[member.role]}
          open={member.user_id === userId
            ? canManageSchedules ? () => setPanel({ type: 'profile' }) : undefined
            : isLeader ? () => setPanel({ type: 'memberRole', userId: member.user_id }) : undefined} />)}
      </>}
      {group && data && tab === 'schedules' && <>
        <View style={[styles.row, styles.between]}><Title>Escalas</Title>
        </View>
        <Calendar value={selectedDate} onChange={setSelectedDate} counts={scheduleCounts} />
        <Text accessibilityRole="header" style={styles.section}>{agendaDate(selectedDate)}</Text>
        {periods.map(({ value, label, icon }) => {
          const entries = dailySchedules.filter(entry => entry.service_period === value);
          return <View key={value} style={visual.periodSection}>
            <View style={[styles.row, styles.between]}>
              <View style={styles.row}>
                <Icon name={icon} size={18} tint={color.goldInk} />
                <Text accessibilityRole="header" style={styles.label}>{label}</Text>
              </View>
              {canManageSchedules && <IconButton name="plus" label={'Nova escala · ' + label}
                onPress={() => setPanel({ type: 'editSchedule', date: selectedDate, period: value })} />}
            </View>
            {entries.length ? entries.map(entry => <ScheduleCard key={entry.id} schedule={entry}
              minister={memberNames.get(entry.minister_user_id ?? '')}
              open={() => setPanel({ type: 'schedule', schedule: entry })} />) : <Message>Sem escalas neste período.</Message>}
          </View>;
        })}
      </>}
    </ScrollView>
    {group && <View style={visual.navigation}>
      {tabs.map(({ key, label, icon }) => <Pressable key={key} accessibilityRole="tab"
        accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)}
        style={[visual.navItem, tab === key && visual.navActive]}>
        <Icon name={icon} size={19} tint={tab === key ? color.green : color.muted} />
        <Text style={[visual.navText, tab === key && visual.navTextActive]}>{label}</Text>
      </Pressable>)}
    </View>}
    {panel?.type === 'groups' && <Sheet title="Grupos e conta" close={close}>
      {groups.map(entry => <Item key={entry.id} icon="users" title={entry.name}
        description={entry.id === groupId ? 'Grupo atual' : roleLabels[entry.role]}
        open={() => selectGroup(entry.id)} />)}
      <Button label="Criar grupo" icon="plus" onPress={() => setPanel({ type: 'create' })} />
      <Button label="Entrar com convite" icon="key" secondary onPress={() => setPanel({ type: 'join' })} />
      {canManageSchedules && ownMember && <Button label="Editar meu perfil" secondary onPress={() => setPanel({ type: 'profile' })} />}
      <Button label="Sair da conta" icon="log-out" secondary onPress={exit} />
    </Sheet>}
    {(panel?.type === 'create' || panel?.type === 'join') &&
      <Sheet title={panel.type === 'join' ? 'Entrar com convite' : 'Criar grupo'} close={close}>
        <GroupForm key={panel.type} join={panel.type === 'join'} save={saveGroup} />
      </Sheet>}
    {panel?.type === 'invite' && isLeader && group && <Sheet title="Convidar integrante" close={close}><Invite group={group} /></Sheet>}
    {panel?.type === 'instruments' && isLeader && group && data && <Sheet title="Instrumentos e funções" close={close}>
      <InstrumentCatalog groupId={group.id} instruments={data.instruments} onSaved={saveCatalogEntry} />
    </Sheet>}
    {isLeader && group && roleMember && <Sheet title={roleMember.name} close={close}>
      <MemberRoleForm key={roleMember.user_id} group={group} member={roleMember} save={save} />
    </Sheet>}
    {panel?.type === 'profile' && canManageSchedules && group && ownMember && <Sheet title="Meu perfil" close={close}>
      <ProfileForm groupId={group.id} member={ownMember} save={save} />
    </Sheet>}
    {panel?.type === 'editSong' && isLeader && group && <Sheet title={song ? 'Editar música' : 'Nova música'} close={close}>
      <SongForm groupId={group.id} song={song} save={save} />
    </Sheet>}
    {panel?.type === 'editSchedule' && canManageSchedules && group && data && <Sheet title={schedule ? 'Editar escala' : 'Nova escala'} close={close}>
      <ScheduleForm groupId={group.id} data={data} schedule={schedule} save={save}
        initialDate={panel.date ?? localDate()} initialPeriod={panel.period} onSaved={setSelectedDate} />
    </Sheet>}
    {panel?.type === 'song' && song && <Sheet title={song.title} close={() => repertoire ? setPanel({ type: 'schedule', schedule: repertoire.schedule }) : close()}>
      <Message>{song.artist} · Tom {song.musical_key}</Message>
      {pdfTypes.map(({ column, label }) => {
        const path = song[column];
        return <View key={column} style={styles.card}>
          <Text style={styles.section}>{label}</Text>
          {path ? <Button label={'Abrir PDF da ' + label.toLowerCase()} icon="file-text" secondary
            onPress={() => setPanel({ type: 'songPdf', song, path, label, repertoire })} />
            : <Message>Nenhum PDF anexado.</Message>}
        </View>;
      })}
      {validReference(song.reference_url) && <Button label="Abrir referência" icon="external-link" secondary onPress={() => {
        Linking.openURL(song.reference_url).catch(() => Alert.alert('Não foi possível abrir a referência.'));
      }} />}
      {isLeader && <>
        <Button label="Editar música" icon="edit-2" onPress={() => setPanel({ type: 'editSong', song })} />
        <Button label="Excluir música" secondary onPress={() => remove('songs', song.id)} />
      </>}
    </Sheet>}
    {panel?.type === 'songPdf' && <SongPdf key={panel.path + ':' + chordIndex} path={panel.path} kindLabel={panel.label} songTitle={panel.song.title}
      previous={chordIndex > 0 ? () => moveChord(-1) : undefined}
      next={chordIndex >= 0 && chordIndex + 1 < chordSequence.length ? () => moveChord(1) : undefined}
      close={() => setPanel({ type: 'song', song: panel.song, repertoire })} />}
    {panel?.type === 'schedule' && schedule && data && <Sheet title={schedule.title} close={close}>
      <Message>{dateLabel(schedule.service_date)} · {periodLabel(schedule.service_period)}</Message>
      {schedule.minister_user_id === homeUserId
        ? <Text style={visual.ministerBadge}>Você é o ministrante</Text>
        : <Text style={styles.label}>Ministrante · {memberNames.get(schedule.minister_user_id ?? '') ?? 'A definir'}</Text>}
      <Text style={styles.section}>Repertório</Text>
      {selectedSongs(schedule).map((id, index) => {
        const entry = data.songs.find(item => item.id === id);
        return entry && <Item key={index} icon="music" title={(index + 1) + '. ' + entry.title} description={entry.artist}
          badge={entry.musical_key} open={() => setPanel({ type: 'song', song: entry, repertoire: { schedule, index } })} />;
      })}
      <Text style={styles.section}>Integrantes escalados</Text>
      {schedule.schedule_members.map(({ user_id, schedule_member_instruments }) => {
        const entry = data.members.find(item => item.user_id === user_id);
        const linkedIds = new Set(schedule_member_instruments.map(item => item.instrument_id));
        const description = data.instruments.filter(instrument => linkedIds.has(instrument.id))
          .map(instrument => instrument.name).join(' · ');
        return entry && <Item key={user_id} icon="user" title={entry.name} description={description}
          badge={user_id === schedule.minister_user_id ? 'Ministrante' : undefined} />;
      })}
      {canManageSchedules && <>
        <Button label="Editar escala" icon="edit-2" onPress={() => setPanel({ type: 'editSchedule', schedule })} />
        <Button label="Excluir escala" secondary onPress={() => remove('schedules', schedule.id)} />
      </>}
    </Sheet>}
  </SafeAreaView>;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!backend);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    if (!backend) return;
    const { data: { subscription } } = backend.auth.onAuthStateChange((_event, current) => {
      setSession(current);
      setReady(true);
    });
    const refresh = (state: string) => {
      if (state === 'active') void backend!.auth.startAutoRefresh();
      else void backend!.auth.stopAutoRefresh();
    };
    refresh(AppState.currentState);
    const state = AppState.addEventListener('change', refresh);
    return () => { subscription.unsubscribe(); state.remove(); void backend!.auth.stopAutoRefresh(); };
  }, []);

  return <SafeAreaProvider>
    <StatusBar barStyle="dark-content" />
    {!ready ? <SafeAreaView style={styles.screen}><Loading /></SafeAreaView>
      : demo || session ? <Workspace key={demo ? 'demo' : session?.user.id} session={session} demo={demo} exitDemo={() => setDemo(false)} />
      : <SafeAreaView style={styles.screen}><AuthScreen preview={() => setDemo(true)} /></SafeAreaView>}
  </SafeAreaProvider>;
}

const visual = StyleSheet.create({
  top: { backgroundColor: color.white, borderBottomColor: color.line, borderBottomWidth: 1 },
  topInner: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 22, paddingVertical: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mark: { width: 39, height: 39, borderRadius: 12, backgroundColor: color.green, alignItems: 'center', justifyContent: 'center' },
  brand: { color: color.deep, fontFamily: serif, fontSize: 27 },
  demo: { color: color.goldInk, fontSize: 13, fontWeight: '700' },
  hero: { position: 'relative', gap: 13, paddingHorizontal: 23, paddingVertical: 26,
    borderRadius: 21, backgroundColor: color.green, overflow: 'hidden' },
  heroName: { textTransform: 'uppercase', color: '#E9CB8B', fontSize: 13, fontWeight: '700', letterSpacing: 1.7 },
  heroTitle: { color: color.white, fontFamily: serif, fontSize: 44, lineHeight: 48 },
  ministerBadge: { alignSelf: 'flex-start', backgroundColor: '#F5E6BF', color: '#654819',
    fontSize: 13, fontWeight: '700', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  assignment: { fontSize: 13, fontWeight: '700' },
  orbitOuter: { position: 'absolute', height: 202, width: 202, right: -65, top: -17, borderRadius: 105,
    borderWidth: 1, borderColor: '#657859', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-17deg' }] },
  orbitInner: { position: 'absolute', height: 148, width: 148, borderRadius: 75, borderColor: '#657859', borderWidth: 1 },
  metrics: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, minHeight: 100, gap: 5, backgroundColor: color.white,
    padding: 10, borderRadius: 15, borderWidth: 1, borderColor: color.line },
  metricCount: { fontFamily: serif, color: color.deep, fontSize: 27 },
  metricText: { color: color.muted, fontSize: 13 },
  date: { width: 53, paddingVertical: 6, borderRadius: 11, backgroundColor: '#F3EBDB', alignItems: 'center' },
  dateDay: { color: color.deep, fontFamily: serif, fontSize: 27 },
  dateMonth: { textTransform: 'uppercase', color: color.goldInk, fontSize: 12, fontWeight: '700' },
  itemTitle: { color: color.deep, fontSize: 16, fontWeight: '700' },
  minister: { color: color.goldInk, fontSize: 13, fontWeight: '700', marginTop: 2 },
  itemIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: color.sage },
  badge: { color: color.goldInk, backgroundColor: '#F3EBDB', borderRadius: 7, padding: 6, fontSize: 12, fontWeight: '700' },
  periodSection: { gap: 8, paddingTop: 9, borderTopColor: color.line, borderTopWidth: 1 },
  navigation: { backgroundColor: color.white, borderTopColor: color.line, borderTopWidth: 1,
    flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 7, paddingVertical: 6, gap: 4 },
  navItem: { flex: 1, maxWidth: 160, alignItems: 'center', justifyContent: 'center', gap: 4,
    minHeight: 53, borderRadius: 12 },
  navActive: { backgroundColor: color.sage },
  navText: { color: color.muted, fontSize: 12 },
  navTextActive: { color: color.green, fontWeight: '700' },
});
