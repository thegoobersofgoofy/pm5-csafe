// Appendix A enumerated values (PM5 CSAFE Communication Definition rev 0.27)

const list = (...names) => Object.fromEntries(names.map((n, i) => [i, n]));

export const OPERATIONAL_STATE = {
  ...list('Reset', 'Ready', 'Workout', 'Warm-up', 'Race', 'Power-off', 'Pause',
    'Invoke boot loader', 'Power-off ship', 'Idle charge', 'Idle', 'Mfg test',
    'Firmware update', 'Drag factor'),
  100: 'Drag factor calibration',
};

export const ERG_MODEL_TYPE = list('Model D/E', 'Model C/B', 'Model A');

export const ERG_MACHINE_TYPE = {
  0: 'Model D, static', 1: 'Model C, static', 2: 'Model A, static', 3: 'Model B, static',
  5: 'Model E, static', 7: 'Rower simulator', 8: 'Dynamic, static',
  16: 'Model A, slides', 17: 'Model B, slides', 18: 'Model C, slides', 19: 'Model D, slides', 20: 'Model E, slides',
  32: 'Dynamic, linked', 64: 'Dynamometer, static', 128: 'SkiErg, static', 143: 'Ski simulator',
  192: 'Bike', 193: 'Bike, arms', 194: 'Bike, no arms', 207: 'Bike simulator',
  224: 'MultiErg row', 225: 'MultiErg ski', 226: 'MultiErg bike',
};

export const WORKOUT_TYPE = list(
  'JustRow, no splits', 'JustRow, splits', 'Fixed distance, no splits', 'Fixed distance, splits',
  'Fixed time, no splits', 'Fixed time, splits', 'Fixed time interval', 'Fixed distance interval',
  'Variable interval', 'Variable interval, undefined rest', 'Fixed calorie, splits',
  'Fixed watt-minute, splits', 'Fixed calorie interval');

export const INTERVAL_TYPE = {
  ...list('Time', 'Distance', 'Rest', 'Time, undefined rest', 'Distance, undefined rest',
    'Undefined rest', 'Calorie', 'Calorie, undefined rest', 'Watt-minute', 'Watt-minute, undefined rest'),
  255: 'None',
};

export const WORKOUT_STATE = list(
  'Wait to begin', 'Workout row', 'Countdown pause', 'Interval rest', 'Interval work time',
  'Interval work distance', 'Interval rest end → work time', 'Interval rest end → work distance',
  'Interval work time → rest', 'Interval work distance → rest', 'Workout end', 'Terminate',
  'Workout logged', 'Rearm');

export const ROWING_STATE = list('Inactive', 'Active');

export const STROKE_STATE = list('Waiting for min speed', 'Waiting to accelerate', 'Driving',
  'Dwelling after drive', 'Recovery');

export const DURATION_TYPE = { 0x00: 'Time', 0x40: 'Calories', 0x80: 'Distance', 0xc0: 'Watt-minutes' };

export const DISPLAY_UNITS = list('Time/meters', 'Pace', 'Watts', 'Caloric burn rate', 'Calories');
export const DISPLAY_TYPE = list('Standard', 'Force/velocity', 'Pace boat', 'Per stroke', 'Simple', 'Target');

export const WORKOUT_NUMBER = list('Programmed', 'Standard 1', 'Standard 2', 'Standard 3', 'Standard 4',
  'Standard 5', 'Custom 1', 'Custom 2', 'Custom 3', 'Custom 4', 'Custom 5',
  'Favorite 1', 'Favorite 2', 'Favorite 3', 'Favorite 4', 'Favorite 5');

export const PROGRAMMING_MODE = list('Disable', 'Enable');
export const STROKE_RATE_STATE = list('Idle', 'Steady', 'Increasing', 'Decreasing');
export const START_TYPE = list('Random', 'Countdown', 'Random modified', 'Immediate', 'Wait for flywheel');

export const RACE_OPERATION_TYPE = list('Disable', 'Participation request', 'Sleep', 'Erg init',
  'Phys addr init', 'Race warmup', 'Race init', 'Time sync', 'Race wait to start', 'Start',
  'False start', 'Terminate', 'Idle', 'Tach sim enable', 'Tach sim disable');

export const RACE_STATE = list('Idle', 'Countdown', 'Rowing', 'Interval rest', 'End interval',
  'End workout race', 'Terminate workout race', 'False start', 'Inactive');

export const RACE_TYPE = list(
  'Fixed dist, single', 'Fixed time, single', 'Fixed dist, team', 'Fixed time, team', 'Workout race start',
  'Fixed cal, single', 'Fixed cal, team', 'Fixed dist relay, single', 'Fixed time relay, single',
  'Fixed cal relay, single', 'Fixed dist relay, team', 'Fixed time relay, team', 'Fixed cal relay, team',
  'Fixed dist multi-activity seq, single', 'Fixed time multi-activity seq, single',
  'Fixed cal multi-activity seq, single', 'Fixed dist multi-activity seq, team',
  'Fixed time multi-activity seq, team', 'Fixed cal multi-activity seq, team',
  'Fixed dist Ergathlon', 'Fixed time Ergathlon', 'Fixed cal Ergathlon',
  'Fixed dist multi-activity sim, single', 'Fixed time multi-activity sim, single',
  'Fixed cal multi-activity sim, single', 'Fixed dist multi-activity sim, team',
  'Fixed time multi-activity sim, team', 'Fixed cal multi-activity sim, team',
  'Fixed dist Biathlon', 'Fixed cal Biathlon', 'Fixed dist relay no-change, single',
  'Fixed time relay no-change, single', 'Fixed cal relay no-change, single',
  'Fixed time cal-score, single', 'Fixed time cal-score, team',
  'Fixed dist time-cap, single', 'Fixed cal time-cap, single');

export const RACE_START_STATE = list('Init', 'Prepare', 'Wait ready', 'Wait attention', 'Wait row',
  'Countdown', 'Row', 'False start');

export const SCREEN_TYPE = list('None', 'Workout', 'Race', 'CSAFE', 'Diag', 'Mfg');

export const SCREEN_VALUE_WORKOUT = {
  ...list('None', 'Prepare to row workout', 'Terminate workout', 'Rearm workout', 'Refresh logcard',
    'Prepare to race start', 'Go to main screen', 'Log device busy warning', 'Log device select user',
    'Reset race params', 'Cable test slave', 'Fish game', 'Display participant info',
    'Display participant info w/ confirm'),
  20: 'Display: target', 21: 'Display: standard', 22: 'Display: force/velocity', 23: 'Display: pace boat',
  24: 'Display: per stroke', 25: 'Display: simple',
  30: 'Units: time/meters', 31: 'Units: pace', 32: 'Units: watts', 33: 'Units: caloric burn rate',
  34: 'Target game basic', 35: 'Target game advanced', 36: 'Dart game', 37: 'USB wait ready',
  38: 'Tach cable test disable', 39: 'Tach sim disable', 40: 'Tach sim 1:12', 41: 'Tach sim 1:35',
  42: 'Tach sim 1:42', 43: 'Tach sim 3:04', 44: 'Tach sim 3:14', 45: 'Tach cable test enable',
  46: 'Units: calories', 47: 'Virtual key A', 48: 'Virtual key B', 49: 'Virtual key C', 50: 'Virtual key D',
  51: 'Virtual key E', 52: 'Virtual key Units', 53: 'Virtual key Display', 54: 'Virtual key Menu',
  55: 'Tach sim random', 255: 'Screen redraw',
};

export const SCREEN_VALUE_RACE = {
  ...list('None', 'Set physical addr', 'Confirm physical addr', 'Warmup for race', 'Prepare to race',
    'False start race', 'Terminate race', 'Auto set phys addr', 'Set participant list', 'Sync race time',
    'Prepare to sleep', 'Reset race params', 'Set default comm params', 'Race idle', 'Erg address status',
    'Race idle row', 'Display race bitmap', 'Display race text', 'Set logical addr', 'Confirm logical addr',
    'Erg slave discovery', 'Go to main screen', 'Reset erg', 'Set units default'),
  39: 'Tach sim disable', 40: 'Tach sim 1:12', 41: 'Tach sim 1:35', 42: 'Tach sim 1:42', 43: 'Tach sim 3:04',
  44: 'Tach sim 3:14', 45: 'Tach cable test enable', 46: 'Ergathlon mode disable',
  47: 'RS-485 FW update progress', 48: 'Terminate race & preserve results', 49: 'Tach sim random',
  255: 'Screen redraw',
};

export const SCREEN_VALUE_CSAFE = {
  0: 'None', 1: 'User ID', 2: 'Prepare to row workout', 3: 'Go to main screen', 4: 'Custom',
  250: 'Race channel open', 251: 'Race channel close', 255: 'Screen redraw',
};

export const SCREEN_STATUS = list('Inactive', 'Pending', 'In progress');

export const STATUS_TYPE = list('None', 'Battery level 1 warning', 'Battery level 2 warning', 'Log device state',
  'Power source', 'Workout logged', 'Flywheel', 'Bad utility', 'FW update', 'Unsupported USB host device',
  'USB drive', 'Load control', 'USB logbook', 'Log storage capacity warning', 'Factory calibration warning',
  'Verify calibration warning', 'Service calibration warning');

export const DISPLAY_UPDATE_RATE = list('5 Hz', '4 Hz', '2 Hz');
export const CPU_TICK_RATE = { 4: 'Low (128 ticks/s)', 2: 'Med (256 ticks/s)', 1: 'High (512 ticks/s)' };
export const TACH_WIRE = { 0: 'OK', 1: 'Not plugged', 2: 'Tach wire broken', 3: 'Generator broken', 255: 'Disabled' };
export const TACH_SIM = list('Disabled', 'Enabled');
export const HRM_CHANNEL_STATUS = list('Inactive', 'Discovery', 'Paired');
export const GAME_ID = list('None', 'Fish', 'Dart', 'Target basic', 'Target advanced', 'Cross training');
export const SPLIT_DURATION_TYPE = { 0x00: 'Time', 0x40: 'Calories', 0x80: 'Distance', 0xc0: 'Watt-minutes' };
export const MEMORY_DEVICE = list('ESRAM', 'Ext SRAM', 'FLASH');
export const ENABLE = list('Disable', 'Enable');

export const LOG_STRUCTURE = {
  21: 'Log header', 22: 'Log fixed header data', 23: 'Log split data', 24: 'Log fixed interval header',
  25: 'Log fixed interval data', 26: 'Log variable interval header', 27: 'Log variable interval data',
  128: 'Combined header + fixed header data', 129: 'Combined header + fixed interval header',
  130: 'Combined header + variable interval header',
};

// CSAFE public units specifiers (from public CSAFE spec; values seen in doc samples: 0x21 km, 0x58 watt)
export const UNITS = {
  0x01: 'mile', 0x02: '0.1 mile', 0x03: '0.01 mile', 0x04: '0.001 mile', 0x05: 'ft', 0x06: 'inch',
  0x07: 'lbs', 0x08: '0.1 lbs', 0x0a: '10 ft', 0x10: 'mile/hr', 0x11: '0.1 mile/hr', 0x12: '0.01 mile/hr',
  0x13: 'ft/min', 0x21: 'km', 0x22: '0.1 km', 0x23: '0.01 km', 0x24: 'meter', 0x25: '0.1 meter',
  0x26: 'cm', 0x27: 'kg', 0x28: '0.1 kg', 0x30: 'km/hr', 0x31: '0.1 km/hr', 0x32: '0.01 km/hr',
  0x33: 'meter/min', 0x37: 'min/mile', 0x38: 'min/km', 0x39: 'sec/km', 0x3a: 'sec/mile',
  0x41: 'floors', 0x42: '0.1 floors', 0x43: 'steps', 0x44: 'revolutions', 0x45: 'strides', 0x46: 'strokes',
  0x47: 'beats', 0x48: 'calories', 0x49: 'kp', 0x4a: '% grade', 0x4b: '0.01 % grade', 0x4c: '0.1 % grade',
  0x4f: '0.1 floors/min', 0x50: '0.1 floors/min', 0x51: 'steps/min', 0x52: 'revs/min', 0x53: 'strides/min',
  0x54: 'strokes/min', 0x55: 'beats/min', 0x56: 'calories/min', 0x57: 'calories/hr', 0x58: 'watts',
  0x59: 'kpm', 0x5a: 'inch-lb', 0x5b: 'foot-lb', 0x5c: 'newton-meters', 0x60: 'amperes', 0x61: '0.001 amperes',
  0x62: 'volts', 0x63: '0.001 volts',
};

export const enumName = (table, v) => (table && table[v] !== undefined ? table[v] : `Unknown (${v})`);
