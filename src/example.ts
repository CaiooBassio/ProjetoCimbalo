import type { Group, GroupData } from './data';
import { localDate } from './dates';

export const exampleGroup: Group = { id: 'demo', name: 'Louvor da Igreja', role: 'member' };
const nextService = new Date();
nextService.setDate(nextService.getDate() + 7 - nextService.getDay());
const date = localDate(nextService);

export const exampleData: GroupData = {
  songs: [
    { id: '1', title: 'Bondade de Deus', artist: 'Isaías Saad', musical_key: 'G' },
    { id: '2', title: 'Santo Pra Sempre', artist: 'Gabriel Guedes', musical_key: 'D' },
    { id: '3', title: 'A Casa É Sua', artist: 'Casa Worship', musical_key: 'A' },
    { id: '4', title: 'Em Teus Braços', artist: 'Laura Souguellis', musical_key: 'C' },
  ].map(song => ({ ...song, lyrics_pdf_path: null, chords_pdf_path: null, reference_url: '' })),
  members: [
    { user_id: '1', name: 'Ana Ribeiro', role: 'leader' },
    { user_id: '2', name: 'Lucas Almeida', role: 'member' },
    { user_id: '3', name: 'Mariana Costa', role: 'member' },
    { user_id: '4', name: 'Rafael Souza', role: 'member' },
  ],
  instruments: [],
  schedules: [
    {
      id: '1', title: 'Culto da manhã', service_date: date, service_period: 'morning', minister_user_id: '1',
      schedule_songs: ['1', '2'].map((song_id, index) => ({ song_id, position: index + 1 })),
      schedule_members: ['1', '2'].map(user_id => ({ user_id, schedule_member_instruments: [] })),
    },
    {
      id: '2', title: 'Culto da noite', service_date: date, service_period: 'evening', minister_user_id: '2',
      schedule_songs: ['3', '1', '2'].map((song_id, index) => ({ song_id, position: index + 1 })),
      schedule_members: ['1', '2', '3', '4'].map(user_id => ({ user_id, schedule_member_instruments: [] })),
    },
  ],
};
