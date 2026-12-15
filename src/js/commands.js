// CSAFE command catalog for the Concept2 PM (public + C2 proprietary).
// Source: PM5 CSAFE Communication Definition rev 0.27, pages 50–55 and 58–77.
//
// Byte order: the doc lists public commands (and the public PM-specific 0x1A wrapper)
// LSB-first, and the proprietary wrappers (0x76/0x77/0x7E/0x7F) MSB-first. Its worked
// samples agree (0x1A SET_SPLITDURATION 500m = F4 01 00 00; 0x76 SET_WORKOUTDURATION
// 2000m = 00 00 07 D0). Encoders/decoders take the byte order from the wrapper by
// default; the UI can force one order for responses in case real firmware differs.

import * as E from './enums.js';
import { hex } from './csafe.js';

// ---------- field helpers ----------
const u8 = (name, o = {}) => ({ name, type: 'uint', size: 1, ...o });
const u16 = (name, o = {}) => ({ name, type: 'uint', size: 2, ...o });
const u24 = (name, o = {}) => ({ name, type: 'uint', size: 3, ...o });
const u32 = (name, o = {}) => ({ name, type: 'uint', size: 4, ...o });
const f32 = (name, o = {}) => ({ name, type: 'float', size: 4, ...o });
const en = (name, table, o = {}) => ({ name, type: 'uint', size: 1, enum: table, ...o });
const ascii = (name, size, o = {}) => ({ name, type: 'ascii', size, ...o });
const bytes = (name, size, o = {}) => ({ name, type: 'bytes', size, ...o }); // size null = rest/variable
const block = (name, max, o = {}) => ({ name, type: 'block', max, ...o }); // "bytes read" + fixed-size buffer
const words = (name, max, o = {}) => ({ name, type: 'words', max, ...o }); // "bytes read" + 16-bit words
const t01 = { scale: 0.01, unit: 's', fmt: 'time' };
const t1 = { unit: 's', fmt: 'time' };
const d01 = { scale: 0.1, unit: 'm' };
const pace01 = { scale: 0.01, unit: 's/500m', fmt: 'time' };
const LE = 'le', BE = 'be';

// ---------- the catalog ----------
// ns: 'public' (top-level) or 'pm' (inside a wrapper)
// kind: 'get' (returns data), 'set' (sends data, no response data), 'action' (no data either way)
// args/resp: field lists. wrapper: preferred wrapper for pm commands.
// confirm: ask before sending; danger: shown in red; notImpl: doc says not implemented.
const C = [];
const pub = (id, name, kind, o = {}) => C.push({ ns: 'public', id, name, kind, args: [], resp: [], ...o });
const pm = (id, name, kind, o = {}) => C.push({ ns: 'pm', id, name, kind, args: [], resp: [], ...o });

// ---- Public short commands (p.50–52) ----
pub(0x80, 'CSAFE_GETSTATUS_CMD', 'action', { desc: 'Returns only the status byte', info: true });
pub(0x81, 'CSAFE_RESET_CMD', 'action', { confirm: true });
pub(0x82, 'CSAFE_GOIDLE_CMD', 'action', { confirm: true });
pub(0x83, 'CSAFE_GOHAVEID_CMD', 'action', { confirm: true });
pub(0x85, 'CSAFE_GOINUSE_CMD', 'action', { confirm: true });
pub(0x86, 'CSAFE_GOFINISHED_CMD', 'action', { confirm: true });
pub(0x87, 'CSAFE_GOREADY_CMD', 'action', { confirm: true });
pub(0x88, 'CSAFE_BADID_CMD', 'action', { confirm: true });
pub(0x91, 'CSAFE_GETVERSION_CMD', 'get', { info: true, resp: [u8('Mfg ID'), u8('Class ID'), u8('Model'), u16('HW version'), u16('SW version')] });
pub(0x92, 'CSAFE_GETID_CMD', 'get', { info: true, resp: [ascii('User ID', null)] });
pub(0x93, 'CSAFE_GETUNITS_CMD', 'get', { info: true, resp: [en('Units type', { 0: 'Metric', 1: 'English' })] });
pub(0x94, 'CSAFE_GETSERIAL_CMD', 'get', { info: true, resp: [ascii('Serial number', 9)] });
pub(0x98, 'CSAFE_GETLIST_CMD', 'get', { notImpl: true });
pub(0x99, 'CSAFE_GETUTILIZATION_CMD', 'get', { notImpl: true });
pub(0x9a, 'CSAFE_GETMOTORCURRENT_CMD', 'get', { notImpl: true });
pub(0x9b, 'CSAFE_GETODOMETER_CMD', 'get', { info: true, resp: [u32('Distance'), en('Units', E.UNITS)] });
pub(0x9c, 'CSAFE_GETERRORCODE_CMD', 'get', { info: true, resp: [u24('Error code', { errorCode: true })] });
pub(0x9d, 'CSAFE_GETSERVICECODE_CMD', 'get', { notImpl: true });
pub(0x9e, 'CSAFE_GETUSERCFG1_CMD', 'get', { notImpl: true });
pub(0x9f, 'CSAFE_GETUSERCFG2_CMD', 'get', { notImpl: true });
pub(0xa0, 'CSAFE_GETTWORK_CMD', 'get', { info: true, resp: [u8('Hours'), u8('Minutes'), u8('Seconds')] });
pub(0xa1, 'CSAFE_GETHORIZONTAL_CMD', 'get', { info: true, resp: [u16('Horizontal distance'), en('Units', E.UNITS)] });
pub(0xa2, 'CSAFE_GETVERTICAL_CMD', 'get', { notImpl: true });
pub(0xa3, 'CSAFE_GETCALORIES_CMD', 'get', { info: true, resp: [u16('Total calories', { unit: 'cal' })] });
pub(0xa4, 'CSAFE_GETPROGRAM_CMD', 'get', { info: true, resp: [en('Workout number', E.WORKOUT_NUMBER)] });
pub(0xa5, 'CSAFE_GETSPEED_CMD', 'get', { notImpl: true });
pub(0xa6, 'CSAFE_GETPACE_CMD', 'get', { info: true, resp: [u16('Stroke pace'), en('Units', E.UNITS)] });
pub(0xa7, 'CSAFE_GETCADENCE_CMD', 'get', { info: true, resp: [u16('Stroke rate'), en('Units', E.UNITS)] });
pub(0xa8, 'CSAFE_GETGRADE_CMD', 'get', { notImpl: true });
pub(0xa9, 'CSAFE_GETGEAR_CMD', 'get', { notImpl: true });
pub(0xaa, 'CSAFE_GETUPLIST_CMD', 'get', { notImpl: true });
pub(0xab, 'CSAFE_GETUSERINFO_CMD', 'get', { info: true, resp: [u16('Weight'), en('Units', E.UNITS), u8('Age'), u8('Gender')] });
pub(0xac, 'CSAFE_GETTORQUE_CMD', 'get', { notImpl: true });
pub(0xb0, 'CSAFE_GETHRCUR_CMD', 'get', { info: true, resp: [u8('Heart rate', { unit: 'bpm' })] });
pub(0xb2, 'CSAFE_GETHRTZONE_CMD', 'get', { notImpl: true });
pub(0xb3, 'CSAFE_GETMETS_CMD', 'get', { notImpl: true });
pub(0xb4, 'CSAFE_GETPOWER_CMD', 'get', { info: true, resp: [u16('Stroke watts'), en('Units', E.UNITS)] });
pub(0xb5, 'CSAFE_GETHRAVG_CMD', 'get', { notImpl: true });
pub(0xb6, 'CSAFE_GETHRMAX_CMD', 'get', { notImpl: true });
pub(0xbe, 'CSAFE_GETUSERDATA1_CMD', 'get', { notImpl: true });
pub(0xbf, 'CSAFE_GETUSERDATA2_CMD', 'get', { notImpl: true });
pub(0xc0, 'CSAFE_GETAUDIOCHANNEL_CMD', 'get', { notImpl: true });
pub(0xc1, 'CSAFE_GETAUDIOVOLUME_CMD', 'get', { notImpl: true });
pub(0xc2, 'CSAFE_GETAUDIOMUTE_CMD', 'get', { notImpl: true });
pub(0xe0, 'CSAFE_ENDTEXT_CMD', 'action', { notImpl: true });
pub(0xe1, 'CSAFE_DISPLAYPOPUP_CMD', 'action', { notImpl: true });
pub(0xe5, 'CSAFE_GETPOPUPSTATUS_CMD', 'get', { notImpl: true });

// ---- Public long commands (p.52–53) ----
pub(0x01, 'CSAFE_AUTOUPLOAD_CMD', 'set', { args: [u8('Configuration')] });
pub(0x02, 'CSAFE_UPLIST_CMD', 'set', { notImpl: true });
pub(0x04, 'CSAFE_UPSTATUSSEC_CMD', 'set', { notImpl: true });
pub(0x05, 'CSAFE_UPLISTSEC_CMD', 'set', { notImpl: true });
pub(0x10, 'CSAFE_IDDIGITS_CMD', 'set', { args: [u8('# of digits', { min: 2, max: 5, def: 5 })] });
pub(0x11, 'CSAFE_SETTIME_CMD', 'set', { confirm: true, args: [u8('Hour'), u8('Minute'), u8('Second')] });
pub(0x12, 'CSAFE_SETDATE_CMD', 'set', { confirm: true, args: [u8('Year (offset from 1900)'), u8('Month'), u8('Day')] });
pub(0x13, 'CSAFE_SETTIMEOUT_CMD', 'set', { args: [u8('State timeout', { unit: 's' })] });
pub(0x1b, 'CSAFE_SETUSERCFG2_CMD', 'set', { notImpl: true });
pub(0x20, 'CSAFE_SETTWORK_CMD', 'set', { args: [u8('Hours'), u8('Minutes', { def: 20 }), u8('Seconds')] });
pub(0x21, 'CSAFE_SETHORIZONTAL_CMD', 'set', { args: [u16('Horizontal distance', { def: 2 }), en('Units', E.UNITS, { def: 0x21 })] });
pub(0x22, 'CSAFE_SETVERTICAL_CMD', 'set', { notImpl: true });
pub(0x23, 'CSAFE_SETCALORIES_CMD', 'set', { args: [u16('Total calories')] });
pub(0x24, 'CSAFE_SETPROGRAM_CMD', 'set', { args: [en('Workout', E.WORKOUT_NUMBER), u8("Don't care")] });
pub(0x25, 'CSAFE_SETSPEED_CMD', 'set', { notImpl: true });
pub(0x28, 'CSAFE_SETGRADE_CMD', 'set', { notImpl: true });
pub(0x29, 'CSAFE_SETGEAR_CMD', 'set', { notImpl: true });
pub(0x2b, 'CSAFE_SETUSERINFO_CMD', 'set', { notImpl: true });
pub(0x2c, 'CSAFE_SETTORQUE_CMD', 'set', { notImpl: true });
pub(0x2d, 'CSAFE_SETLEVEL_CMD', 'set', { notImpl: true });
pub(0x30, 'CSAFE_SETTARGETHR_CMD', 'set', { notImpl: true });
pub(0x33, 'CSAFE_SETMETS_CMD', 'set', { notImpl: true });
pub(0x34, 'CSAFE_SETPOWER_CMD', 'set', { args: [u16('Stroke watts', { def: 200 }), en('Units', E.UNITS, { def: 0x58 })] });
pub(0x35, 'CSAFE_SETHRZONE_CMD', 'set', { notImpl: true });
pub(0x36, 'CSAFE_SETHRMAX_CMD', 'set', { notImpl: true });
pub(0x40, 'CSAFE_SETCHANNELRANGE_CMD', 'set', { notImpl: true });
pub(0x41, 'CSAFE_SETVOLUMERANGE_CMD', 'set', { notImpl: true });
pub(0x42, 'CSAFE_SETAUDIOMUTE_CMD', 'set', { notImpl: true });
pub(0x43, 'CSAFE_SETAUDIOCHANNEL_CMD', 'set', { notImpl: true });
pub(0x44, 'CSAFE_SETAUDIOVOLUME_CMD', 'set', { notImpl: true });
pub(0x60, 'CSAFE_STARTTEXT_CMD', 'set', { notImpl: true });
pub(0x61, 'CSAFE_APPENDTEXT_CMD', 'set', { notImpl: true });
pub(0x65, 'CSAFE_GETTEXTSTATUS_CMD', 'get', { notImpl: true });
pub(0x70, 'CSAFE_GETCAPS_CMD', 'get', {
  args: [u8('Capability code', { enum: { 0: '0: Frame limits', 1: '1', 2: '2' } })],
  resp: [bytes('Capability data', null)],
  respFn: (data, ctx) => (ctx.args?.[0] === 0 && data.length >= 3)
    ? [{ name: 'Max Rx frame', value: data[0], text: `${data[0]} bytes` }, { name: 'Max Tx frame', value: data[1], text: `${data[1]} bytes` }, { name: 'Min interframe', value: data[2], text: `${data[2]} ms` }]
    : null,
});
// wrappers (handled specially by the composer)
pub(0x1a, 'CSAFE_SETUSERCFG1_CMD', 'wrapper', { desc: 'PM-specific command wrapper (LSB-first fields)' });
pub(0x76, 'CSAFE_SETPMCFG_CMD', 'wrapper', { desc: 'C2 proprietary wrapper: set config' });
pub(0x77, 'CSAFE_SETPMDATA_CMD', 'wrapper', { desc: 'C2 proprietary wrapper: set data' });
pub(0x7e, 'CSAFE_GETPMCFG_CMD', 'wrapper', { desc: 'C2 proprietary wrapper: get config' });
pub(0x7f, 'CSAFE_GETPMDATA_CMD', 'wrapper', { desc: 'C2 proprietary wrapper: get data' });

// ---- C2 proprietary short GET configuration (p.58–61), wrapper 0x7E ----
const GC = { wrapper: 0x7e }, GD = { wrapper: 0x7f }, SC = { wrapper: 0x76 }, SD = { wrapper: 0x77 };
pm(0x80, 'CSAFE_PM_GET_FW_VERSION', 'get', { ...GC, info: true, resp: [ascii('FW version', 16)] });
pm(0x81, 'CSAFE_PM_GET_HW_VERSION', 'get', { ...GC, info: true, resp: [ascii('HW version', 16)] });
pm(0x82, 'CSAFE_PM_GET_HW_ADDRESS', 'get', { ...GC, info: true, resp: [u32('HW address (serial #)')] });
pm(0x83, 'CSAFE_PM_GET_TICK_TIMEBASE', 'get', { ...GC, info: true, resp: [f32('Tick timebase')] });
pm(0x84, 'CSAFE_PM_GET_HRM', 'get', { ...GC, info: true, resp: [en('Channel status', E.HRM_CHANNEL_STATUS), u8('Device mfg ID'), u8('Device type'), u16('Device num')] });
pm(0x85, 'CSAFE_PM_GET_DATETIME', 'get', { ...GC, info: true, resp: [u8('Hours (1–12)'), u8('Minutes'), en('Meridiem', { 0: 'AM', 1: 'PM' }), u8('Month'), u8('Day'), u16('Year', { order: BE })] });
pm(0x86, 'CSAFE_PM_GET_SCREENSTATESTATUS', 'get', { ...GC, info: true, resp: [en('Screen type', E.SCREEN_TYPE), u8('Screen value'), en('Screen status', E.SCREEN_STATUS)] });
pm(0x87, 'CSAFE_PM_GET_RACE_LANE_REQUEST', 'get', { ...GC, info: true, resp: [u8('Erg physical address')] });
pm(0x88, 'CSAFE_PM_GET_RACE_ENTRY_REQUEST', 'get', { ...GC, info: true, resp: [u8('Erg logical address')] });
pm(0x89, 'CSAFE_PM_GET_WORKOUTTYPE', 'get', { ...GC, info: true, resp: [en('Workout type', E.WORKOUT_TYPE)] });
pm(0x8a, 'CSAFE_PM_GET_DISPLAYTYPE', 'get', { ...GC, info: true, resp: [en('Display type', E.DISPLAY_TYPE)] });
pm(0x8b, 'CSAFE_PM_GET_DISPLAYUNITS', 'get', { ...GC, info: true, resp: [en('Display units', E.DISPLAY_UNITS)] });
pm(0x8c, 'CSAFE_PM_GET_LANGUAGETYPE', 'get', { ...GC, info: true, resp: [u8('Language type')] });
pm(0x8d, 'CSAFE_PM_GET_WORKOUTSTATE', 'get', { ...GC, info: true, resp: [en('Workout state', E.WORKOUT_STATE)] });
pm(0x8e, 'CSAFE_PM_GET_INTERVALTYPE', 'get', { ...GC, info: true, resp: [en('Interval type', E.INTERVAL_TYPE)] });
pm(0x8f, 'CSAFE_PM_GET_OPERATIONALSTATE', 'get', { ...GC, info: true, resp: [en('Operational state', E.OPERATIONAL_STATE)] });
pm(0x90, 'CSAFE_PM_GET_LOGCARDSTATE', 'get', { ...GC, info: true, resp: [u8('Log card state')] });
pm(0x91, 'CSAFE_PM_GET_LOGCARDSTATUS', 'get', { ...GC, info: true, resp: [u8('Log card status')] });
pm(0x92, 'CSAFE_PM_GET_POWERUPSTATE', 'get', { ...GC, info: true, resp: [u8('Power-up state')] });
pm(0x93, 'CSAFE_PM_GET_ROWINGSTATE', 'get', { ...GC, info: true, resp: [en('Rowing state', E.ROWING_STATE)] });
pm(0x94, 'CSAFE_PM_GET_SCREENCONTENT_VERSION', 'get', { ...GC, info: true, resp: [ascii('Screen content version', 16)] });
pm(0x95, 'CSAFE_PM_GET_COMMUNICATIONSTATE', 'get', { ...GC, info: true, resp: [u8('Communication state')] });
pm(0x96, 'CSAFE_PM_GET_RACEPARTICIPANTCOUNT', 'get', { ...GC, info: true, resp: [u8('Race participant count')] });
pm(0x97, 'CSAFE_PM_GET_BATTERYLEVELPERCENT', 'get', { ...GC, info: true, resp: [u8('Battery level', { unit: '%' })] });
pm(0x98, 'CSAFE_PM_GET_RACEMODESTATUS', 'get', {
  ...GC, info: true, resp: [u32('HW address'), en('Race operation type', E.RACE_OPERATION_TYPE), en('Race state', E.RACE_STATE),
    en('Race start state', E.RACE_START_STATE), en('Rowing state', E.ROWING_STATE), u8('EPM status'), u8('Battery level', { unit: '%' }),
    en('Tach wire test status', E.TACH_WIRE), en('Tach simulator status', E.TACH_SIM), en('Workout state', E.WORKOUT_STATE),
    en('Workout type', E.WORKOUT_TYPE), en('Operational state', E.OPERATIONAL_STATE)],
});
pm(0x99, 'CSAFE_PM_GET_INTERNALLOGPARAMS', 'get', { ...GC, info: true, resp: [u32('Log start address'), u16('Last log entry length')] });
pm(0x9a, 'CSAFE_PM_GET_PRODUCTCONFIGURATION', 'get', { ...GC, info: true, resp: [u16('PM base HW revision'), u16('PM base SW revision'), u8('SW build number'), u8('LCD mfg ID'), bytes('Unused', 4)] });
pm(0x9b, 'CSAFE_PM_GET_ERGSLAVEDISCOVERREQUESTSTATUS', 'get', { ...GC, info: true, resp: [u8('Status'), u8('# erg slaves present')] });
pm(0x9c, 'CSAFE_PM_GET_WIFICONFIG', 'get', { ...GC, info: true, resp: [u8('Configuration index'), u8('WEP mode')] });
pm(0x9d, 'CSAFE_PM_GET_CPUTICKRATE', 'get', { ...GC, info: true, resp: [en('CPU/tick rate', E.CPU_TICK_RATE)] });
pm(0x9e, 'CSAFE_PM_GET_LOGCARDUSERCENSUS', 'get', { ...GC, info: true, resp: [u8('# users on card'), u8('Current user #')] });
pm(0x9f, 'CSAFE_PM_GET_WORKOUTINTERVALCOUNT', 'get', { ...GC, info: true, resp: [u8('Workout interval count')] });
pm(0xe8, 'CSAFE_PM_GET_WORKOUTDURATION', 'get', { ...GC, info: true, resp: [en('Duration type', E.DURATION_TYPE), u32('Duration')] });
pm(0xe9, 'CSAFE_PM_GET_WORKOTHER', 'get', { ...GC, info: true, resp: [u32('Work other')] });
pm(0xea, 'CSAFE_PM_GET_EXTENDED_HRM', 'get', { ...GC, info: true, resp: [en('HRM channel status', E.HRM_CHANNEL_STATUS), u8('HRM mfg ID'), u8('HRM device type'), u32('HRM device number')] });
pm(0xeb, 'CSAFE_PM_GET_DEFCALIBRATIONVERFIED', 'get', { ...GC, info: true, resp: [u8('DF calibration verified')] });
pm(0xec, 'CSAFE_PM_GET_FLYWHEELSPEED', 'get', { ...GC, info: true, resp: [u16('Flywheel speed', { unit: 'rpm' })] });
pm(0xed, 'CSAFE_PM_GET_ERGMACHINETYPE', 'get', { ...GC, info: true, resp: [en('Erg machine type', E.ERG_MACHINE_TYPE)] });
pm(0xee, 'CSAFE_PM_GET_RACE_BEGINEND_TICKCOUNT', 'get', { ...GC, info: true, resp: [u32('Race begin tick'), u32('Race end tick')] });
pm(0xef, 'CSAFE_PM_GET_PM5_FWUPDATESTATUS', 'get', { ...GC, info: true, resp: [u16('Update info type'), u16('Update status')] });

// ---- C2 proprietary long GET configuration (p.61–63) ----
pm(0x50, 'CSAFE_PM_GET_ERG_NUMBER', 'get', { ...GC, args: [u32('HW address')], resp: [u8('Erg #')] });
pm(0x51, 'CSAFE_PM_GET_ERGNUMBERREQUEST', 'get', { ...GC, args: [u8('Logical erg # requested'), u8('Physical erg # requested')], resp: [u8('Logical erg #'), u32('HW address'), u8('Physical erg #')] });
pm(0x52, 'CSAFE_PM_GET_USERIDSTRING', 'get', { ...GC, info: true, infoArgs: [0], args: [u8('User number')], resp: [ascii('User ID', 10)] });
pm(0x53, 'CSAFE_PM_GET_LOCALRACEPARTICIPANT', 'get', { ...GC, args: [en('Race type', E.RACE_TYPE), u32('Race length'), u8('Race participants'), en('Race state', E.RACE_STATE)], resp: [u32('HW address'), ascii('User ID', 6), en('Machine type', E.ERG_MACHINE_TYPE)] });
pm(0x54, 'CSAFE_PM_GET_USER_ID', 'get', { ...GC, info: true, infoArgs: [0], args: [u8('User number')], resp: [u8('User number'), u32('User ID')] });
pm(0x55, 'CSAFE_PM_GET_USER_PROFILE', 'get', { ...GC, info: true, infoArgs: [0], args: [u8('User number')], resp: [u8('User number'), u16('Weight'), u8('DOB day'), u8('DOB month'), u16('DOB year'), u8('Gender')] });
pm(0x56, 'CSAFE_PM_GET_HRBELT_INFO', 'get', { ...GC, info: true, infoArgs: [0], args: [u8('User number')], resp: [u8('User number'), u8('Mfg ID'), u8('Device type'), u16('Belt ID')] });
pm(0x57, 'CSAFE_PM_GET_EXTENDED_HRBELT_INFO', 'get', { ...GC, info: true, infoArgs: [0], args: [u8('User number')], resp: [u8('User number'), u8('Mfg ID'), u8('Device type'), u32('Belt ID')] });
pm(0x58, 'CSAFE_PM_GET_CURRENT_LOG_STRUCTURE', 'get', { ...GC, args: [en('Structure ID', E.LOG_STRUCTURE, { def: 21 }), u8('Split/interval # (1–M)', { def: 1 })], resp: [en('Structure ID', E.LOG_STRUCTURE), u8('Split/interval #'), block('Data', null)] });

// ---- C2 proprietary short GET data (p.63–66), wrapper 0x7F ----
pm(0xa0, 'CSAFE_PM_GET_WORKTIME', 'get', { ...GD, info: true, live: true, resp: [u32('Work time', t01), u8('Fractional work time', { optional: true })] });
pm(0xa1, 'CSAFE_PM_GET_PROJECTED_WORKTIME', 'get', { ...GD, info: true, resp: [u32('Projected work time', t01)] });
pm(0xa2, 'CSAFE_PM_GET_TOTAL_RESTTIME', 'get', { ...GD, info: true, resp: [u32('Total rest time', t01)] });
pm(0xa3, 'CSAFE_PM_GET_WORKDISTANCE', 'get', { ...GD, info: true, live: true, resp: [u32('Work distance', d01), u8('Fractional work distance', { optional: true })] });
pm(0xa4, 'CSAFE_PM_GET_TOTAL_WORKDISTANCE', 'get', { ...GD, info: true, resp: [u32('Total work distance', { unit: 'm' })] });
pm(0xa5, 'CSAFE_PM_GET_PROJECTED_WORKDISTANCE', 'get', { ...GD, info: true, resp: [u32('Projected work distance', { unit: 'm' })] });
pm(0xa6, 'CSAFE_PM_GET_RESTDISTANCE', 'get', { ...GD, info: true, resp: [u16('Rest distance', { unit: 'm' })] });
pm(0xa7, 'CSAFE_PM_GET_TOTAL_RESTDISTANCE', 'get', { ...GD, info: true, resp: [u32('Total rest distance', { unit: 'm' })] });
pm(0xa8, 'CSAFE_PM_GET_STROKE_500M_PACE', 'get', { ...GD, info: true, live: true, resp: [u32('Pace /500m', pace01)] });
pm(0xa9, 'CSAFE_PM_GET_STROKE_POWER', 'get', { ...GD, info: true, live: true, resp: [u32('Stroke power', { unit: 'W' })] });
pm(0xaa, 'CSAFE_PM_GET_STROKE_CALORICBURNRATE', 'get', { ...GD, info: true, resp: [u32('Stroke cal/hr', { unit: 'cal/hr' })] });
pm(0xab, 'CSAFE_PM_GET_SPLIT_AVG_500M_PACE', 'get', { ...GD, info: true, resp: [u32('Split avg pace /500m', pace01)] });
pm(0xac, 'CSAFE_PM_GET_SPLIT_AVG_POWER', 'get', { ...GD, info: true, resp: [u32('Split avg power', { unit: 'W' })] });
pm(0xad, 'CSAFE_PM_GET_SPLIT_AVG_CALORICBURNRATE', 'get', { ...GD, info: true, resp: [u32('Split avg cal/hr', { unit: 'cal/hr' })] });
pm(0xae, 'CSAFE_PM_GET_SPLIT_AVG_CALORIES', 'get', { ...GD, info: true, resp: [u32('Split avg calories', { unit: 'cal' })] });
pm(0xaf, 'CSAFE_PM_GET_TOTAL_AVG_500MPACE', 'get', { ...GD, info: true, live: true, resp: [u32('Total avg pace /500m', pace01)] });
pm(0xb0, 'CSAFE_PM_GET_TOTAL_AVG_POWER', 'get', { ...GD, info: true, resp: [u32('Total avg power', { unit: 'W' })] });
pm(0xb1, 'CSAFE_PM_GET_TOTAL_AVG_CALORICBURNRATE', 'get', { ...GD, info: true, resp: [u32('Total avg cal/hr', { unit: 'cal/hr' })] });
pm(0xb2, 'CSAFE_PM_GET_TOTAL_AVG_CALORIES', 'get', { ...GD, info: true, live: true, resp: [u32('Total calories', { unit: 'cal' })] });
pm(0xb3, 'CSAFE_PM_GET_STROKE_RATE', 'get', { ...GD, info: true, live: true, resp: [u8('Stroke rate', { unit: 'spm' })] });
pm(0xb4, 'CSAFE_PM_GET_SPLIT_AVG_STROKERATE', 'get', { ...GD, info: true, resp: [u8('Split avg stroke rate', { unit: 'spm' })] });
pm(0xb5, 'CSAFE_PM_GET_TOTAL_AVG_STROKERATE', 'get', { ...GD, info: true, resp: [u8('Total avg stroke rate', { unit: 'spm' })] });
pm(0xb6, 'CSAFE_PM_GET_AVG_HEART_RATE', 'get', { ...GD, info: true, live: true, resp: [u8('Avg heart rate', { unit: 'bpm' })] });
pm(0xb7, 'CSAFE_PM_GET_ENDING_AVG_HEARTRATE', 'get', { ...GD, info: true, resp: [u8('Split/interval avg HR', { unit: 'bpm' })] });
pm(0xb8, 'CSAFE_PM_GET_REST_AVG_HEARTRATE', 'get', { ...GD, info: true, resp: [u8('Rest interval avg HR', { unit: 'bpm' })] });
pm(0xb9, 'CSAFE_PM_GET_SPLITTIME', 'get', { ...GD, info: true, resp: [u32('Elapsed time / split', t01)] });
pm(0xba, 'CSAFE_PM_GET_LAST_SPLITTIME', 'get', { ...GD, info: true, resp: [u32('Last elapsed time / split', t01)] });
pm(0xbb, 'CSAFE_PM_GET_SPLITDISTANCE', 'get', { ...GD, info: true, resp: [u32('Work distance / split', d01)] });
pm(0xbc, 'CSAFE_PM_GET_LAST_SPLITDISTANCE', 'get', { ...GD, info: true, resp: [u32('Last work distance / split', d01)] });
pm(0xbd, 'CSAFE_PM_GET_LAST_RESTDISTANCE', 'get', { ...GD, info: true, resp: [u32('Last rest interval distance', { unit: 'm' })] });
pm(0xbe, 'CSAFE_PM_GET_TARGETPACETIME', 'get', { ...GD, info: true, resp: [u32('Target pace time', pace01)] });
pm(0xbf, 'CSAFE_PM_GET_STROKESTATE', 'get', { ...GD, info: true, live: true, resp: [en('Stroke state', E.STROKE_STATE)] });
pm(0xc0, 'CSAFE_PM_GET_STROKERATESTATE', 'get', { ...GD, info: true, resp: [en('Stroke rate state', E.STROKE_RATE_STATE)] });
pm(0xc1, 'CSAFE_PM_GET_DRAGFACTOR', 'get', { ...GD, info: true, live: true, resp: [u8('Drag factor')] });
pm(0xc2, 'CSAFE_PM_GET_ENCODER_PERIOD', 'get', { ...GD, info: true, resp: [f32('Encoder period')] });
pm(0xc3, 'CSAFE_PM_GET_HEARTRATESTATE', 'get', { ...GD, info: true, resp: [u8('Heart rate state')] });
pm(0xc4, 'CSAFE_PM_GET_SYNC_DATA', 'get', { ...GD, info: true, resp: [f32('Sync data')] });
pm(0xc5, 'CSAFE_PM_GET_SYNCDATAALL', 'get', { ...GD, info: true, resp: [f32('Work distance'), f32('Work time'), f32('Stroke pace'), f32('Avg heart rate')] });
pm(0xc6, 'CSAFE_PM_GET_RACE_DATA', 'get', {
  ...GD, info: true, resp: [u32('Tick timestamp'), u32('Total race meters'), u16('500m pace'), u32('Race elapsed time'), u8('Stroke rate'),
    en('Race state', E.RACE_STATE), u8('Battery level', { unit: '%' }), en('Stroke state', E.STROKE_STATE), en('Rowing', E.ROWING_STATE),
    u8('EPM status'), en('Race operation type', E.RACE_OPERATION_TYPE), en('Race start state', E.RACE_START_STATE)],
});
pm(0xc7, 'CSAFE_PM_GET_TICK_TIME', 'get', { ...GD, info: true, resp: [u32('Tick time')] });
pm(0xc8, 'CSAFE_PM_GET_ERRORTYPE', 'get', { ...GD, info: true, resp: [u8('Error type')] });
pm(0xc9, 'CSAFE_PM_GET_ERRORVALUE', 'get', { ...GD, info: true, resp: [u16('Error value', { errorCode: true })] });
pm(0xca, 'CSAFE_PM_GET_STATUSTYPE', 'get', { ...GD, info: true, resp: [en('Status type', E.STATUS_TYPE)] });
pm(0xcb, 'CSAFE_PM_GET_STATUSVALUE', 'get', { ...GD, info: true, resp: [u8('Status value')] });
pm(0xcc, 'CSAFE_PM_GET_EPMSTATUS', 'get', { ...GD, info: true, resp: [u8('EPM status')] });
pm(0xcd, 'CSAFE_PM_GET_DISPLAYUPDATETIME', 'get', { ...GD, info: true, resp: [u32('Display update time')] });
pm(0xce, 'CSAFE_PM_GET_SYNCFRACTIONALTIME', 'get', { ...GD, info: true, resp: [u8('EPM fractional time')] });
pm(0xcf, 'CSAFE_PM_GET_RESTTIME', 'get', { ...GD, info: true, resp: [u16('Rest time', { ...t01, order: LE })], respOrder: LE });

// ---- C2 proprietary long GET data (p.66–69) ----
pm(0x68, 'CSAFE_PM_GET_MEMORY', 'get', { ...GD, args: [en('Device type', E.MEMORY_DEVICE), u32('Start address'), u8('Block length', { def: 64, max: 64 })], resp: [block('Data', 64)] });
pm(0x69, 'CSAFE_PM_GET_LOGCARD_MEMORY', 'get', { ...GD, args: [u32('Start address'), u8('Block length', { def: 64, max: 64 })], resp: [block('Data', 64)] });
pm(0x6a, 'CSAFE_PM_GET_INTERNALLOGMEMORY', 'get', { ...GD, args: [u32('Start address'), u8('Block length', { def: 64, max: 64 })], resp: [block('Data', 64)] });
pm(0x6b, 'CSAFE_PM_GET_FORCEPLOTDATA', 'get', { ...GD, args: [u8('Block length (bytes)', { def: 32, max: 32 })], resp: [words('Force samples', 32)], respOrder: LE });
pm(0x6c, 'CSAFE_PM_GET_HEARTBEATDATA', 'get', { ...GD, args: [u8('Block length (bytes)', { def: 32, max: 32 })], resp: [words('Heartbeat samples', 32)], respOrder: LE });
pm(0x6d, 'CSAFE_PM_GET_UI_EVENTS', 'get', { ...GD, info: true, infoArgs: [0], args: [u8('Unused (0)')], resp: [u16('UI events', { fmt: 'hex' })] });
pm(0x6e, 'CSAFE_PM_GET_STROKESTATS', 'get', {
  ...GD, info: true, infoArgs: [0], args: [u8('Unused (0)')],
  resp: [u16('Stroke distance', { scale: 0.01, unit: 'm' }), u8('Stroke drive time', { scale: 0.01, unit: 's' }), u16('Stroke recovery time', { scale: 0.01, unit: 's' }),
    u8('Stroke length', { scale: 0.01, unit: 'm' }), u16('Drive counter'), u16('Peak drive force', { scale: 0.1, unit: 'lbf' }), u16('Impulse drive force', { scale: 0.1, unit: 'lbf' }),
    u16('Avg drive force', { scale: 0.1, unit: 'lbf' }), u16('Work per stroke', { scale: 0.1, unit: 'J' })],
});
pm(0x70, 'CSAFE_PM_GET_DIAGLOG_RECORD_NUM', 'get', { ...GD, args: [u8('Record type')], resp: [u8('Record type'), u16('Record num')] });
pm(0x71, 'CSAFE_PM_GET_DIAGLOG_RECORD', 'get', { ...GD, args: [u8('Record type'), u16('Record index'), u16('Record offset bytes')], resp: [u8('Record type'), u16('Record index'), u16('Valid record bytes'), bytes('Data', null)] });
pm(0x72, 'CSAFE_PM_GET_CURRENT_WORKOUT_HASH', 'get', { ...GD, info: true, infoArgs: [0], args: [u8('Unused (0)')], resp: [bytes('Hash', 8), bytes('Unused', null)] });
pm(0x78, 'CSAFE_PM_GET_GAME_SCORE', 'get', { ...GD, info: true, infoArgs: [0], args: [u8('Unused (0)')], resp: [en('Game ID', E.GAME_ID), u16('Game score')] });

// ---- C2 proprietary short SET (p.69) ----
pm(0xe0, 'CSAFE_PM_SET_RESET_ALL', 'action', { ...SC, notImpl: true });
pm(0xe1, 'CSAFE_PM_SET_RESET_ERG_NUMBER', 'action', { ...SC, confirm: true });
pm(0xd0, 'CSAFE_PM_SET_SYNC_DISTANCE', 'action', { ...SD, confirm: true });
pm(0xd1, 'CSAFE_PM_SET_SYNC_STROKE_PACE', 'action', { ...SD, confirm: true });
pm(0xd2, 'CSAFE_PM_SET_SYNC_AVG_HEARTRATE', 'action', { ...SD, confirm: true });
pm(0xd3, 'CSAFE_PM_SET_SYNC_TIME', 'action', { ...SD, confirm: true });
pm(0xd4, 'CSAFE_PM_SET_SYNC_SPLIT_DATA', 'action', { ...SD, notImpl: true });
pm(0xd5, 'CSAFE_PM_SET_SYNC_ENCODER_PERIOD', 'action', { ...SD, notImpl: true });
pm(0xd6, 'CSAFE_PM_SET_SYNC_VERSION_INFO', 'action', { ...SD, notImpl: true });
pm(0xd7, 'CSAFE_PM_SET_SYNC_RACETICKTIME', 'action', { ...SD, confirm: true });
pm(0xd8, 'CSAFE_PM_SET_SYNC_DATAALL', 'action', { ...SD, confirm: true });
pm(0xd9, 'CSAFE_PM_SET_SYNC_ROWINGACTIVE_TIME', 'action', { ...SD, confirm: true });

// ---- C2 proprietary long SET configuration (p.69–73), wrapper 0x76 ----
const durType = en('Duration type', E.DURATION_TYPE, { def: 0x80 });
pm(0x00, 'CSAFE_PM_SET_BAUDRATE', 'set', { ...SC, notImpl: true });
pm(0x01, 'CSAFE_PM_SET_WORKOUTTYPE', 'set', { ...SC, args: [en('Workout type', E.WORKOUT_TYPE, { def: 1 })] });
pm(0x02, 'CSAFE_PM_SET_STARTTYPE', 'set', { ...SC, notImpl: true });
pm(0x03, 'CSAFE_PM_SET_WORKOUTDURATION', 'set', { ...SC, args: [durType, u32('Duration (time 0.01 s / m / cal)', { def: 2000 })] });
pm(0x04, 'CSAFE_PM_SET_RESTDURATION', 'set', { ...SC, args: [u16('Rest duration (s)', { def: 30 })] });
pm(0x05, 'CSAFE_PM_SET_SPLITDURATION', 'set', { ...SC, args: [durType, u32('Duration (time 0.01 s / m / cal)', { def: 500 })] });
pm(0x06, 'CSAFE_PM_SET_TARGETPACETIME', 'set', { ...SC, args: [u32('Pace time (0.01 s)', { def: 10000 })] });
pm(0x07, 'CSAFE_PM_SET_INTERVALIDENTIFIER', 'set', { ...SC, notImpl: true });
pm(0x08, 'CSAFE_PM_SET_OPERATIONALSTATE', 'set', { ...SC, notImpl: true });
pm(0x09, 'CSAFE_PM_SET_RACETYPE', 'set', { ...SC, confirm: true, args: [en('Race type', E.RACE_TYPE)] });
pm(0x0a, 'CSAFE_PM_SET_WARMUPDURATION', 'set', { ...SC, notImpl: true });
pm(0x0b, 'CSAFE_PM_SET_RACELANESETUP', 'set', { ...SC, confirm: true, args: [u8('Erg physical address'), u8('Race lane number')] });
pm(0x0c, 'CSAFE_PM_SET_RACELANEVERIFY', 'set', { ...SC, confirm: true, args: [u8('Erg physical address'), u8('Race lane number')] });
pm(0x0d, 'CSAFE_PM_SET_RACESTARTPARAMS', 'set', { ...SC, confirm: true, args: [en('Start type', E.START_TYPE), u8('Count start / race start state'), u32('Ready tick count'), u32('Attention tick count / countdown ticks per number'), u32('Row tick count')] });
pm(0x0e, 'CSAFE_PM_SET_ERGSLAVEDISCOVERYREQUEST', 'set', { ...SC, confirm: true, args: [u8('Starting erg slave address')] });
pm(0x0f, 'CSAFE_PM_SET_BOATNUMBER', 'set', { ...SC, confirm: true, args: [u8('Boat number')] });
pm(0x10, 'CSAFE_PM_SET_ERGNUMBER', 'set', { ...SC, confirm: true, args: [u32('HW address'), u8('Erg number (logical address)')] });
pm(0x11, 'CSAFE_PM_SET_COMMUNICATIONSTATE', 'set', { ...SC, notImpl: true });
pm(0x12, 'CSAFE_PM_SET_CMDUPLIST', 'set', { ...SC, notImpl: true });
pm(0x13, 'CSAFE_PM_SET_SCREENSTATE', 'set', { ...SC, args: [en('Screen type', E.SCREEN_TYPE, { def: 1 }), u8('Screen value', { def: 1, enumBy: 0 })] });
pm(0x14, 'CSAFE_PM_CONFIGURE_WORKOUT', 'set', { ...SC, args: [en('Programming mode', E.PROGRAMMING_MODE, { def: 1 })] });
pm(0x15, 'CSAFE_PM_SET_TARGETAVGWATTS', 'set', { ...SC, args: [u16('Avg watts')] });
pm(0x16, 'CSAFE_PM_SET_TARGETCALSPERHR', 'set', { ...SC, args: [u16('Cal/hr')] });
pm(0x17, 'CSAFE_PM_SET_INTERVALTYPE', 'set', { ...SC, args: [en('Interval type', E.INTERVAL_TYPE)] });
pm(0x18, 'CSAFE_PM_SET_WORKOUTINTERVALCOUNT', 'set', { ...SC, args: [u8('Interval count / index')] });
pm(0x19, 'CSAFE_PM_SET_DISPLAYUPDATERATE', 'set', { ...SC, args: [en('Display update rate', E.DISPLAY_UPDATE_RATE)] });
pm(0x1a, 'CSAFE_PM_SET_AUTHENPASSWORD', 'set', { ...SC, confirm: true, args: [u32('HW address'), bytes('Auth password', 8)], resp: [u8('Result')], kindNote: 'returns result' });
pm(0x1b, 'CSAFE_PM_SET_TICKTIME', 'set', { ...SC, confirm: true, args: [u32('Tick time')] });
pm(0x1c, 'CSAFE_PM_SET_TICKTIMEOFFSET', 'set', { ...SC, confirm: true, args: [u32('Tick time offset')] });
pm(0x1d, 'CSAFE_PM_SET_RACEDATASAMPLETICKS', 'set', { ...SC, confirm: true, args: [u32('Sample tick')] });
pm(0x1e, 'CSAFE_PM_SET_RACEOPERATIONTYPE', 'set', { ...SC, confirm: true, danger: 'Anything but Disable requires extended frame addressing afterwards', args: [en('Race operation type', E.RACE_OPERATION_TYPE)] });
pm(0x1f, 'CSAFE_PM_SET_RACESTATUSDISPLAYTICKS', 'set', { ...SC, confirm: true, args: [u32('Display tick')] });
pm(0x20, 'CSAFE_PM_SET_RACESTATUSWARNINGTICKS', 'set', { ...SC, confirm: true, args: [u32('Warning tick')] });
pm(0x21, 'CSAFE_PM_SET_RACEIDLEMODEPARAMS', 'set', { ...SC, confirm: true, args: [u16('Doze sec'), u16('Sleep sec'), bytes('Unused', 4)] });
pm(0x22, 'CSAFE_PM_SET_DATETIME', 'set', { ...SC, confirm: true, args: [u8('Hours (1–12)'), u8('Minutes'), en('Meridiem', { 0: 'AM', 1: 'PM' }), u8('Month'), u8('Day'), u16('Year')] });
pm(0x23, 'CSAFE_PM_SET_LANGUAGETYPE', 'set', { ...SC, confirm: true, args: [u8('Language type')] });
pm(0x24, 'CSAFE_PM_SET_WIFICONFIG', 'set', { ...SC, confirm: true, args: [u8('Config index'), u8('WEP mode')] });
pm(0x25, 'CSAFE_PM_SET_CPUTICKRATE', 'set', { ...SC, confirm: true, danger: 'Changes CPU speed', args: [en('CPU/tick rate', E.CPU_TICK_RATE)] });
pm(0x26, 'CSAFE_PM_SET_LOGCARDUSER', 'set', { ...SC, confirm: true, args: [u8('Logcard user #')] });
pm(0x27, 'CSAFE_PM_SET_SCREENERRORMODE', 'set', { ...SC, args: [en('Mode', E.ENABLE)] });
pm(0x28, 'CSAFE_PM_SET_CABLETEST', 'set', { ...SC, confirm: true, danger: 'PM3/PM4 only, not to be used by the PC', args: [en('Mode', E.ENABLE), bytes('Dummy data', 79)] });
pm(0x29, 'CSAFE_PM_SET_USER_ID', 'set', { ...SC, confirm: true, args: [u8('User number'), u32('User ID')] });
pm(0x2a, 'CSAFE_PM_SET_USER_PROFILE', 'set', { ...SC, confirm: true, args: [u8('User number'), u16('Weight'), u8('DOB day'), u8('DOB month'), u16('DOB year'), u8('Gender')] });
pm(0x2b, 'CSAFE_PM_SET_HRM', 'set', { ...SC, confirm: true, args: [u8('Device mfg ID'), u8('Device type'), u16('Device num')] });
pm(0x2c, 'CSAFE_PM_SET_RACESTARTINGPHYSICALADDRESS', 'set', { ...SC, confirm: true, args: [u8('Physical address of first erg')] });
pm(0x2d, 'CSAFE_PM_SET_HRBELT_INFO', 'set', { ...SC, confirm: true, args: [u8('User number'), u8('Mfg ID'), u8('Device type'), u16('Belt ID')] });
pm(0x2f, 'CSAFE_PM_SET_SENSOR_CHANNEL', 'set', { ...SC, confirm: true, args: [u8('RF frequency'), u16('RF period Hz'), u8('Datapage pattern'), u8('Activity timeout')] });

// ---- C2 proprietary long SET data (p.73–77), wrapper 0x77 ----
pm(0x30, 'CSAFE_PM_SET_TEAM_DISTANCE', 'set', { ...SD, notImpl: true });
pm(0x31, 'CSAFE_PM_SET_TEAM_FINISH_TIME', 'set', { ...SD, notImpl: true });
pm(0x32, 'CSAFE_PM_SET_RACEPARTICIPANT', 'set', { ...SD, confirm: true, args: [u8('Racer ID (physical addr)'), ascii('Racer name (≤16, NUL-terminated)', 17)] });
pm(0x33, 'CSAFE_PM_SET_RACESTATUS', 'set', { ...SD, confirm: true, args: [bytes('Racer status block (29 bytes)', 29)] });
pm(0x34, 'CSAFE_PM_SET_LOGCARD_MEMORY', 'set', { ...SD, confirm: true, danger: 'Writes log card memory', args: [u32('Start address'), u8('Block length', { max: 64 }), bytes('Data (64)', 64)], resp: [u8('Bytes written')] });
pm(0x35, 'CSAFE_PM_SET_DISPLAYSTRING', 'set', { ...SD, args: [ascii('Text (≤32 chars)', null, { def: 'HELLO' })] });
pm(0x36, 'CSAFE_PM_SET_DISPLAYBITMAP', 'set', { ...SD, confirm: true, args: [u16('Bitmap index'), u8('Block length', { max: 64 }), bytes('Data (64)', 64)], resp: [u16('Total bitmap bytes')] });
pm(0x37, 'CSAFE_PM_SET_LOCALRACEPARTICIPANT', 'set', { ...SD, confirm: true, args: [en('Race type', E.RACE_TYPE), u32('Race length'), u8('Race participants'), en('Race state', E.RACE_STATE), u8('Race lane')] });
pm(0x38, 'CSAFE_PM_SET_GAMEPARAMS', 'set', { ...SD, args: [en('Game type', E.GAME_ID), u32('Workout duration time'), u32('Split duration time'), u32('Target pace time'), u32('Target avg watts'), u32('Target cal/hr'), u8('Target stroke rate')] });
pm(0x39, 'CSAFE_PM_SET_EXTENDED_HRBELT_INFO', 'set', { ...SD, confirm: true, args: [u8('Unused'), u8('HRM mfg ID'), u8('HRM device type'), u32('HRM belt ID')] });
pm(0x3a, 'CSAFE_PM_SET_EXTENDED_HRM', 'set', { ...SD, confirm: true, args: [u8('HRM mfg ID'), u8('HRM device type'), u32('HRM belt ID')] });
pm(0x3b, 'CSAFE_PM_SET_LEDBACKLIGHT', 'set', { ...SD, args: [en('State', E.ENABLE, { def: 1 }), u8('Intensity (0–100%)', { def: 100, max: 100 })] });
pm(0x3c, 'CSAFE_PM_SET_DIAGLOG_RECORD_ARCHIVE', 'set', { ...SD, confirm: true, danger: 'Archives diagnostic log records', args: [u8('Record type'), u16('Record index (65535 = all)')] });
pm(0x3d, 'CSAFE_PM_SET_WIRELESS_CHANNEL_CONFIG', 'set', { ...SD, confirm: true, danger: 'Can disable BLE mobile channel (and this connection)', args: [u32('Channel bit mask', { fmt: 'hex' })] });
pm(0x3e, 'CSAFE_PM_SET_RACECONTROLPARAMS', 'set', { ...SD, confirm: true, args: [u16('Undefined rest→work transition (s)'), u16('Undefined rest interval (s)'), u32('Race prompt bitmap duration (s)'), u32('Time cap duration (s)')] });

export const CATALOG = C;
const byKey = new Map(C.map(c => [`${c.ns}:${c.id}`, c]));
export const lookup = (ns, id) => byKey.get(`${ns}:${id}`);

/** Does a response to this command carry data? true / false / undefined (unknown). */
export function expectsData(ns, id) {
  const c = lookup(ns, id);
  if (!c) return undefined;
  if (c.kind === 'wrapper') return true;
  if (c.notImpl) return undefined;
  return c.resp.length > 0;
}

// ---------- byte order ----------
/** wrapper → default byte order for its sub-command fields */
export const wrapperOrder = (wrapperId) => (wrapperId === 0x1a || wrapperId == null ? LE : BE);

let respOverride = null; // null = per doc, 'le' | 'be'
export const setResponseOrderOverride = (v) => { respOverride = v || null; };
export const getResponseOrderOverride = () => respOverride;

// ---------- encode args ----------
export function fieldSize(f, value) {
  if (f.type === 'ascii' && f.size == null) return String(value ?? '').length;
  if ((f.type === 'bytes') && f.size == null) return (value ?? []).length;
  return f.size;
}

/** values: array matching cmd.args. Numbers for uint, string for ascii, number[] for bytes. */
export function encodeArgs(cmd, values, order) {
  const out = [];
  cmd.args.forEach((f, i) => {
    let v = values?.[i] ?? f.def ?? (f.type === 'ascii' ? '' : f.type === 'bytes' ? [] : 0);
    const o = f.order ?? order;
    if (f.type === 'uint') {
      v = Number(v);
      if (!Number.isFinite(v) || v < 0) throw new Error(`${f.name}: must be a non-negative number`);
      const max = 2 ** (8 * f.size) - 1;
      if (v > max) throw new Error(`${f.name}: max ${max}`);
      const b = [];
      for (let k = 0; k < f.size; k++) b.push(Math.floor(v / 2 ** (8 * k)) & 0xff);
      out.push(...(o === BE ? b.reverse() : b));
    } else if (f.type === 'float') {
      const dv = new DataView(new ArrayBuffer(4));
      dv.setFloat32(0, Number(v), o === LE);
      out.push(...new Uint8Array(dv.buffer));
    } else if (f.type === 'ascii') {
      const s = String(v);
      const codes = Array.from(s, ch => ch.charCodeAt(0) & 0xff);
      if (f.size != null) { while (codes.length < f.size) codes.push(0); codes.length = f.size; }
      out.push(...codes);
    } else if (f.type === 'bytes') {
      const arr = Array.isArray(v) ? v : Array.from(v);
      if (f.size != null) { const a = arr.slice(0, f.size); while (a.length < f.size) a.push(0); out.push(...a); } else out.push(...arr);
    }
  });
  return out;
}

// ---------- decode responses ----------
export function fmtTime(sec) {
  if (!Number.isFinite(sec)) return String(sec);
  const neg = sec < 0; sec = Math.abs(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const ss = s.toFixed(sec % 1 ? 2 : 0).padStart(sec % 1 ? 5 : 2, '0');
  return (neg ? '-' : '') + (h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`);
}

function readUint(data, off, size, order) {
  let v = 0;
  for (let k = 0; k < size; k++) {
    const b = data[off + (order === BE ? k : size - 1 - k)];
    v = v * 256 + b;
  }
  return v;
}

function describe(f, raw, errorNames) {
  if (f.enum) return `${f.enum[raw] ?? 'Unknown'} (${raw})`;
  if (f.errorCode) return errorNames?.[raw] ? `${raw} — ${errorNames[raw]}` : String(raw);
  if (f.fmt === 'hex') return '0x' + raw.toString(16).toUpperCase();
  const scaled = f.scale ? raw * f.scale : raw;
  const num = f.scale ? +scaled.toFixed(4) : scaled;
  if (f.fmt === 'time') return `${fmtTime(num)} (${num} ${f.unit ?? ''})`.replace(' )', ')');
  return f.unit ? `${num} ${f.unit}` : String(num);
}

/**
 * Decode response data for a command.
 * ctx: {ns, wrapper, args, errorNames}. Returns {fields:[{name, raw, value, text, hex}], extra:[...]}.
 */
export function decodeResponse(cmd, data, ctx = {}) {
  const out = { fields: [], extra: [] };
  if (!cmd) { if (data.length) out.extra = data; return out; }
  if (cmd.respFn) { const r = cmd.respFn(data, ctx); if (r) { out.fields = r; return out; } }
  let order = cmd.ns === 'public' ? LE : (respOverride ?? cmd.respOrder ?? wrapperOrder(ctx.wrapper));
  if (respOverride && cmd.ns === 'pm') order = respOverride;
  let off = 0;
  for (const f of cmd.resp) {
    const remain = data.length - off;
    if (remain <= 0) { if (!f.optional) out.fields.push({ name: f.name, text: '(missing)', missing: true }); continue; }
    const o = f.order && !respOverride ? f.order : order;
    if (f.type === 'uint') {
      if (remain < f.size) { out.fields.push({ name: f.name, text: `(short: ${hex(data.slice(off))})`, missing: true }); off = data.length; continue; }
      const raw = readUint(data, off, f.size, o);
      out.fields.push({ name: f.name, raw, value: f.scale ? raw * f.scale : raw, text: describe(f, raw, ctx.errorNames), hex: hex(data.slice(off, off + f.size)) });
      off += f.size;
    } else if (f.type === 'float') {
      const dv = new DataView(Uint8Array.from(data.slice(off, off + 4)).buffer);
      const v = remain >= 4 ? dv.getFloat32(0, o === LE) : NaN;
      out.fields.push({ name: f.name, raw: v, value: v, text: Number.isFinite(v) ? String(+v.toPrecision(7)) : '(short)', hex: hex(data.slice(off, off + 4)) });
      off += 4;
    } else if (f.type === 'ascii') {
      const n = f.size ?? remain;
      const sl = data.slice(off, off + n);
      const s = String.fromCharCode(...sl.filter(b => b !== 0));
      out.fields.push({ name: f.name, raw: s, value: s, text: JSON.stringify(s), hex: hex(sl) });
      off += n;
    } else if (f.type === 'bytes') {
      const n = f.size ?? remain;
      const sl = data.slice(off, off + n);
      out.fields.push({ name: f.name, raw: sl, value: sl, text: hex(sl) || '(none)', hex: hex(sl) });
      off += n;
    } else if (f.type === 'block' || f.type === 'words') {
      const count = data[off];
      const buf = data.slice(off + 1, off + 1 + count);
      out.fields.push({ name: 'Bytes read', raw: count, value: count, text: String(count), hex: hex([count]) });
      if (f.type === 'words') {
        const w = [];
        for (let k = 0; k + 1 < buf.length; k += 2) w.push(o === LE ? buf[k] | (buf[k + 1] << 8) : (buf[k] << 8) | buf[k + 1]);
        out.fields.push({ name: f.name, raw: w, value: w, text: w.join(', ') || '(none)', hex: hex(buf), series: true });
      } else {
        out.fields.push({ name: f.name, raw: buf, value: buf, text: hex(buf) || '(none)', hex: hex(buf) });
      }
      off = data.length; // rest is padding ("don't care")
    }
  }
  if (off < data.length) out.extra = data.slice(off);
  return out;
}

/** Commands that are safe to fire off for an information dump, in order. */
export function infoCommands() {
  return C.filter(c => c.info && !c.notImpl);
}

/** Pick the wrapper to use for a pm command given the user's choice ('auto' or a wrapper id). */
export function chooseWrapper(cmd, choice) {
  if (cmd.ns !== 'pm') return null;
  if (choice === 'auto' || choice == null) return cmd.wrapper;
  return Number(choice);
}
