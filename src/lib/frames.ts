import { DisplayRole, Player } from '../types';

export interface FrameInfo {
  className: string;
  label: string;
  textColor: string;
}

export function getPlayerFrame(
  player: Pick<Player, 'points' | 'displayRole'> | null | undefined,
): FrameInfo {
  const role: DisplayRole = player?.displayRole ?? 'player';
  const points = player?.points ?? 0;

  // Role frames take visual priority over score frames
  if (role === 'owner') {
    return {
      className: 'frame-owner',
      label: 'Радужная рамка (Главный админ)',
      textColor: 'text-pink-300',
    };
  }
  if (role === 'admin') {
    return {
      className: 'frame-admin',
      label: 'Красная светящаяся рамка (Админ)',
      textColor: 'text-red-400',
    };
  }
  if (role === 'junior') {
    return {
      className: 'frame-junior',
      label: 'Красная рамка (Младший админ)',
      textColor: 'text-red-300',
    };
  }

  // Score-based frames
  if (points >= 100000) {
    return {
      className: 'frame-diamond',
      label: 'Голубая светящаяся рамка (100 000+)',
      textColor: 'text-sky-300',
    };
  }
  if (points >= 50000) {
    return {
      className: 'frame-gold',
      label: 'Золотая рамка (50 000+)',
      textColor: 'text-amber-300',
    };
  }
  if (points >= 10000) {
    return {
      className: 'frame-silver',
      label: 'Серебряная рамка (10 000+)',
      textColor: 'text-slate-200',
    };
  }
  if (points >= 1000) {
    return {
      className: 'frame-bronze',
      label: 'Бронзовая рамка (1 000+)',
      textColor: 'text-amber-400',
    };
  }

  return {
    className: 'frame-default',
    label: 'Стандартная рамка',
    textColor: 'text-zinc-400',
  };
}

export function getDisplayRoleLabel(role?: DisplayRole): string | null {
  if (role === 'owner') return 'Главный админ';
  if (role === 'admin') return 'Админ';
  if (role === 'junior') return 'Младший админ';
  return null;
}

export const FRAME_LEGEND: { frameClass: string; title: string; requirement: string }[] = [
  { frameClass: 'frame-bronze', title: 'Бронзовая рамка', requirement: '1 000+ баллов' },
  { frameClass: 'frame-silver', title: 'Серебряная рамка', requirement: '10 000+ баллов' },
  { frameClass: 'frame-gold', title: 'Золотая рамка', requirement: '50 000+ баллов' },
  { frameClass: 'frame-diamond', title: 'Голубая со свечением', requirement: '100 000+ баллов' },
  { frameClass: 'frame-junior', title: 'Красная рамка', requirement: 'Младший админ' },
  { frameClass: 'frame-admin', title: 'Красная со свечением', requirement: 'Обычный админ' },
  { frameClass: 'frame-owner', title: 'Радужная рамка', requirement: 'Главный админ' },
];
