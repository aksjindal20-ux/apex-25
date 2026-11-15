export interface GamepadInputState {
  steer: number; // -1 .. +1
  throttle: number; // 0 .. 1
  brake: number; // 0 .. 1
  ers: boolean;
  drsToggleJustPressed: boolean;
  pitJustPressed: boolean;
  cameraJustPressed: boolean;
  pauseJustPressed: boolean;
}

let prevDrsButton = false;
let prevPitButton = false;
let prevCamButton = false;
let prevPauseButton = false;

export function pollGamepad(): GamepadInputState | null {
  if (typeof window === 'undefined' || !navigator.getGamepads) return null;
  const gamepads = navigator.getGamepads();
  let activeGamepad: Gamepad | null = null;
  for (const gp of gamepads) {
    if (gp && gp.connected) {
      activeGamepad = gp;
      break;
    }
  }

  if (!activeGamepad) return null;

  const axes = activeGamepad.axes;
  const buttons = activeGamepad.buttons;

  // Left stick X axis
  let steer = axes[0] ?? 0;
  if (Math.abs(steer) < 0.08) steer = 0;

  // Triggers or buttons for throttle/brake
  // Standard gamepad axes: 2 or 5 for triggers, or buttons 6 and 7
  let throttle = 0;
  let brake = 0;

  if (axes.length > 5) {
    // Some gamepads map triggers to axes 5 and 2
    throttle = Math.max(0, (axes[5] !== undefined ? (axes[5] + 1) * 0.5 : 0));
    brake = Math.max(0, (axes[2] !== undefined ? (axes[2] + 1) * 0.5 : 0));
  }
  if (throttle === 0 && buttons[7]) {
    throttle = buttons[7].value;
  }
  if (brake === 0 && buttons[6]) {
    brake = buttons[6].value;
  }
  if (throttle === 0 && buttons[5]) {
    throttle = buttons[5].value ? 1 : 0;
  }
  if (brake === 0 && buttons[4]) {
    brake = buttons[4].value ? 1 : 0;
  }

  const ers = !!(buttons[0]?.pressed || buttons[5]?.pressed);
  const drsPressed = !!(buttons[1]?.pressed || buttons[3]?.pressed);
  const pitPressed = !!(buttons[2]?.pressed);
  const camPressed = !!(buttons[3]?.pressed);
  const pausePressed = !!(buttons[9]?.pressed || buttons[8]?.pressed);

  const drsToggleJustPressed = drsPressed && !prevDrsButton;
  const pitJustPressed = pitPressed && !prevPitButton;
  const cameraJustPressed = camPressed && !prevCamButton;
  const pauseJustPressed = pausePressed && !prevPauseButton;

  prevDrsButton = drsPressed;
  prevPitButton = pitPressed;
  prevCamButton = camPressed;
  prevPauseButton = pausePressed;

  return {
    steer,
    throttle,
    brake,
    ers,
    drsToggleJustPressed,
    pitJustPressed,
    cameraJustPressed,
    pauseJustPressed,
  };
}
