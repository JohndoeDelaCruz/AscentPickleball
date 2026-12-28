"use client";

import { useState, useTransition } from "react";
import { ThumbsUp } from "lucide-react";
import { stackError, type SessionChampion } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "./toast";

export function SessionChampionKudos({ champion, name, session, finalizedAt, className }: {
  champion: SessionChampion;
  name: string;
  session: string;
  finalizedAt: string;
  className: string;
}) {
  const [reaction, setReaction] = useState<Pick<SessionChampion, "kudos" | "given">>(champion);
  const [pending, startTransition] = useTransition();
  const showToast = useToast();

  function toggleKudos() {
    startTransition(async () => {
      try {
        const { data, error } = await createClient().rpc("paddle_stack_set_kudos", {
          p_session: session,
          p_player: champion.player_id,
          p_finalized_at: finalizedAt,
          p_given: !reaction.given,
        });
        if (error) throw error;
        setReaction(data);
      } catch (error) {
        showToast(stackError(error, "Kudos couldn’t be updated. Try again."), "error");
      }
    });
  }

  return (
    <div className={className}>
      {champion.can_give && (
        <button type="button" className="button button-small" disabled={pending}
          aria-label={`${reaction.given ? "Remove kudos for" : "Give kudos to"} ${name}`}
          aria-pressed={reaction.given} onClick={toggleKudos}>
          <ThumbsUp size={16} aria-hidden="true" /> {reaction.given ? "Kudos given" : "Give kudos"}
        </button>
      )}
      <span aria-live="polite">{reaction.kudos} kudos</span>
    </div>
  );
}
