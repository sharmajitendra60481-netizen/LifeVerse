import { useRef, useState } from "react";

interface MobileControlsProps {
  inVehicle: boolean;
  isAircraft: boolean;
  canInteract: boolean;
  hasWeapon: boolean;
  cameraLabel: string;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onJump: () => void;
  onJumpHold: (held: boolean) => void;
  onDescendHold: (held: boolean) => void;
  onSprint: (active: boolean) => void;
  onAim: (active: boolean) => void;
  onFire: () => void;
  onReload: () => void;
  onHorn: () => void;
  onInteract: () => void;
  onCycleCamera: () => void;
}

export function MobileControls({
  inVehicle,
  isAircraft,
  canInteract,
  hasWeapon,
  cameraLabel,
  onMove,
  onLook,
  onJump,
  onJumpHold,
  onDescendHold,
  onSprint,
  onAim,
  onFire,
  onReload,
  onHorn,
  onInteract,
  onCycleCamera,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const movePointer = useRef<number | null>(null);
  const lookPointer = useRef<number | null>(null);
  const lastLook = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprintOn, setSprintOn] = useState(false);
  const [aimOn, setAimOn] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const releaseStick = () => {
    movePointer.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="lv-mobile-controls">
      {/* Right-half invisible touch-look surface for smooth dual-thumb camera rotation */}
      <div
        className="lv-look-pad"
        onPointerDown={(e) => {
          lookPointer.current = e.pointerId;
          lastLook.current = { x: e.clientX, y: e.clientY };
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (lookPointer.current !== e.pointerId) return;
          const dx = e.clientX - lastLook.current.x;
          const dy = e.clientY - lastLook.current.y;
          lastLook.current = { x: e.clientX, y: e.clientY };
          onLook(dx * 1.45, dy * 1.35);
        }}
        onPointerUp={() => {
          lookPointer.current = null;
        }}
        onPointerCancel={() => {
          lookPointer.current = null;
        }}
      >
        <span className="lv-look-hint">DRAG TO LOOK</span>
      </div>

      {/* Left Virtual Joystick */}
      <div className="lv-mobile-left">
        <div
          ref={padRef}
          className="lv-joystick"
          onPointerDown={(e) => {
            movePointer.current = e.pointerId;
            (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
            updateStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (movePointer.current !== e.pointerId) return;
            updateStick(e.clientX, e.clientY);
          }}
          onPointerUp={releaseStick}
          onPointerCancel={releaseStick}
        >
          <span className="lv-joy-label">{inVehicle ? "DRIVE" : "MOVE"}</span>
          <div
            className="lv-joystick-knob"
            style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
          />
        </div>
      </div>

      {/* Right Action Cluster */}
      <div className="lv-mobile-right">
        <div className="lv-mobile-row">
          <button
            type="button"
            className="lv-touch-btn sm"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCycleCamera();
            }}
          >
            {cameraLabel.split(" ")[0].toUpperCase()}
          </button>
          {(canInteract || inVehicle) && (
            <button
              type="button"
              className="lv-touch-btn active"
              onPointerDown={(e) => {
                e.stopPropagation();
                onInteract();
              }}
            >
              {inVehicle ? "EXIT" : "DRIVE"}
            </button>
          )}
          {inVehicle && !isAircraft && (
            <button
              type="button"
              className="lv-touch-btn sm"
              onPointerDown={(e) => {
                e.stopPropagation();
                onHorn();
              }}
            >
              HORN
            </button>
          )}
          {!inVehicle && hasWeapon && (
            <>
              <button
                type="button"
                className={`lv-touch-btn sm ${aimOn ? "active" : ""}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const next = !aimOn;
                  setAimOn(next);
                  onAim(next);
                }}
              >
                AIM
              </button>
              <button
                type="button"
                className="lv-touch-btn sm"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onReload();
                }}
              >
                RLD
              </button>
            </>
          )}
        </div>

        <div className="lv-mobile-row">
          {!inVehicle && hasWeapon && (
            <button
              type="button"
              className="lv-touch-btn fire"
              onPointerDown={(e) => {
                e.stopPropagation();
                onFire();
              }}
            >
              FIRE
            </button>
          )}
          {isAircraft && (
            <button
              type="button"
              className="lv-touch-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
                onDescendHold(true);
              }}
              onPointerUp={() => onDescendHold(false)}
              onPointerCancel={() => onDescendHold(false)}
              onPointerLeave={() => onDescendHold(false)}
            >
              DOWN
            </button>
          )}
          <button
            type="button"
            className={`lv-touch-btn ${sprintOn ? "active" : ""}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              const next = !sprintOn;
              setSprintOn(next);
              onSprint(next);
            }}
          >
            {inVehicle ? "NITRO" : "RUN"}
          </button>
          <button
            type="button"
            className="lv-touch-btn primary"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (inVehicle) onJumpHold(true);
              else onJump();
            }}
            onPointerUp={() => {
              if (inVehicle) onJumpHold(false);
            }}
            onPointerCancel={() => {
              if (inVehicle) onJumpHold(false);
            }}
            onPointerLeave={() => {
              if (inVehicle) onJumpHold(false);
            }}
          >
            {isAircraft ? "UP" : inVehicle ? "DRIFT" : "JUMP"}
          </button>
        </div>
      </div>
    </div>
  );
}
