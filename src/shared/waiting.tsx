import type { Gate } from "../core/gate";
import { useGate } from "../lib/use-engine";
import { PROBLEMS } from "./problems";

export function Waiting({ gate, exitUrl }: { gate: Gate; exitUrl: string }) {
  const { isAsking, isDenied, number, problem } = useGate(gate);
  return (
    <main className="flex h-dvh flex-col justify-between bg-background px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {isDenied ? (
        <Notice
          title="The host didn't let this device in"
          text="Ask them, then reload this page to try again."
        />
      ) : isAsking ? (
        <div className="appear-late" key="asking">
          <Notice
            title="Waiting for an OK"
            text="Ask the host to allow the device with this number."
          />
          <p
            data-testid="join-number"
            className="mt-8 text-7xl font-semibold tabular-nums"
          >
            {number}
          </p>
        </div>
      ) : problem ? (
        <Notice {...PROBLEMS[problem]} />
      ) : (
        <Notice
          title="Connecting to the room"
          text="Keep Tapshow open on the other device. If nothing happens, the room may have ended."
        />
      )}
      <a
        href={exitUrl}
        className="py-3 text-center text-muted-foreground underline underline-offset-4"
      >
        Leave
      </a>
    </main>
  );
}

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance">
        {title}
      </h1>
      <p className="mt-4 max-w-lg text-lg leading-snug text-muted-foreground">
        {text}
      </p>
    </div>
  );
}
