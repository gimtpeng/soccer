/**
 * Native W3C Gamepad / Controller Bridge (Wave 39)
 *
 * Supports Xbox Series/One, PlayStation DualSense/DualShock, and standard USB/Bluetooth controllers
 * with zero per-frame GC allocations:
 *  - Left Analog Stick (smooth 360-degree movement with 0.16 radial deadzone) + D-Pad
 *  - A/Cross: Short Pass (S) | Y/Triangle: Through Pass (W) | X/Square: Lob/Cross/Slide (A) | B/Circle: Shoot/Tackle (D)
 *  - R2/RT: Sprint (Shift) | R1/RB: Finesse (Z) | L1/LB: Switch/Chip (Q) | L2/LT: Shield/Power (C) | Start: Pause (Escape)
 */

export interface GamepadStateSnapshot {
  connected: boolean;
  name: string;
  moveX: number;
  moveZ: number;
  sprint: boolean;
  holdingZ: boolean;
  holdingC: boolean;
  holdingQ: boolean;
}

const DEADZONE = 0.16;

// Maps standard gamepad button index -> virtual keyboard key & code dispatched cleanly on press/release
const BUTTON_KEY_MAP: Array<[number, string, string]> = [
  [0, 's', 'KeyS'],       // A / Cross -> Pass / Kickoff Pass
  [1, 'd', 'KeyD'],       // B / Circle -> Shoot / Tackle
  [2, 'a', 'KeyA'],       // X / Square -> Lob / Cross / Slide Tackle
  [3, 'w', 'KeyW'],       // Y / Triangle -> Through Pass
  [4, 'q', 'KeyQ'],       // LB / L1 -> Switch Player / Chip Modifier
  [5, 'z', 'KeyZ'],       // RB / R1 -> Finesse Modifier
  [6, 'c', 'KeyC'],       // LT / L2 -> Shield / Power Modifier
  [7, 'e', 'KeyE'],       // RT / R2 -> Sprint (E)
  [8, 'v', 'KeyV'],       // Back / Share -> Camera Toggle
  [9, 'Escape', 'Escape'],// Start / Options -> Pause
  [11, 'f', 'KeyF'],      // R3 -> 5-Star Skill Move (F)
];

class GamepadBridge {
  private prevPressed = new Map<number, boolean>();
  public state: GamepadStateSnapshot = {
    connected: false,
    name: '',
    moveX: 0,
    moveZ: 0,
    sprint: false,
    holdingZ: false,
    holdingC: false,
    holdingQ: false,
  };

  poll(): GamepadStateSnapshot {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      this.state.connected = false;
      return this.state;
    }

    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i]!.connected) {
        pad = pads[i];
        break;
      }
    }

    if (!pad) {
      if (this.state.connected) {
        // Release any held synthetic keys cleanly when controller unplugs
        this.releaseAll();
      }
      this.state.connected = false;
      this.state.name = '';
      this.state.moveX = 0;
      this.state.moveZ = 0;
      this.state.sprint = false;
      this.state.holdingZ = false;
      this.state.holdingC = false;
      this.state.holdingQ = false;
      return this.state;
    }

    this.state.connected = true;
    this.state.name = pad.id.slice(0, 28);

    // 1) Left Analog Stick + D-Pad merged cleanly with radial deadzone
    let ax = pad.axes[0] ?? 0;
    let az = pad.axes[1] ?? 0;
    const mag = Math.hypot(ax, az);
    if (mag < DEADZONE) {
      ax = 0;
      az = 0;
    } else {
      const scaled = Math.min(1, (mag - DEADZONE) / (1 - DEADZONE));
      ax = (ax / mag) * scaled;
      az = (az / mag) * scaled;
    }
    if (pad.buttons[14]?.pressed) ax = -1;
    if (pad.buttons[15]?.pressed) ax = 1;
    if (pad.buttons[12]?.pressed) az = -1;
    if (pad.buttons[13]?.pressed) az = 1;

    this.state.moveX = ax;
    this.state.moveZ = az;
    this.state.sprint = (pad.buttons[7]?.value ?? 0) > 0.25;
    this.state.holdingZ = Boolean(pad.buttons[5]?.pressed);
    this.state.holdingC = (pad.buttons[6]?.value ?? 0) > 0.25;
    this.state.holdingQ = Boolean(pad.buttons[4]?.pressed);

    // 2) Edge-triggered synthetic keyboard events so ALL match phases (Kickoff, Set-Pieces, Online Guest, Pause) work natively!
    for (const [btnIdx, key, code] of BUTTON_KEY_MAP) {
      const b = pad.buttons[btnIdx];
      const down = Boolean(b && (b.pressed || b.value > 0.35));
      const wasDown = this.prevPressed.get(btnIdx) ?? false;
      if (down && !wasDown) {
        this.prevPressed.set(btnIdx, true);
        window.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true }));
      } else if (!down && wasDown) {
        this.prevPressed.set(btnIdx, false);
        window.dispatchEvent(new KeyboardEvent('keyup', { key, code, bubbles: true }));
      }
    }

    return this.state;
  }

  /** Trigger Xbox/DualSense dual-actuator haptic vibration feedback on Power Shots, Woodwork, Slides & Goals! */
  rumble(durationMs = 140, strong = 0.65, weak = 0.4): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    try {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i] as (Gamepad & {
          vibrationActuator?: {
            playEffect?: (type: string, params: Record<string, number>) => Promise<void>;
          };
        }) | null;
        if (pad?.connected && pad.vibrationActuator?.playEffect) {
          pad.vibrationActuator
            .playEffect('dual-rumble', {
              startDelay: 0,
              duration: durationMs,
              weakMagnitude: Math.max(0, Math.min(1, weak)),
              strongMagnitude: Math.max(0, Math.min(1, strong)),
            })
            .catch(() => { });
          break;
        }
      }
    } catch {
      // ignore unsupported browsers
    }
  }

  private releaseAll(): void {
    for (const [btnIdx, key, code] of BUTTON_KEY_MAP) {
      if (this.prevPressed.get(btnIdx)) {
        this.prevPressed.set(btnIdx, false);
        window.dispatchEvent(new KeyboardEvent('keyup', { key, code, bubbles: true }));
      }
    }
  }
}

export const gamepadBridge = new GamepadBridge();
