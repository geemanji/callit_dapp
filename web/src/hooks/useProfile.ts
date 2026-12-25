import { supabase } from "@/integrations/supabase/client";
import { useWallet } from "@/hooks/useWallet";
import { useAction, useMe } from "@/hooks/usePlayer";

export function useProfile() {
  const { money, request } = useWallet();
  const { data: me } = useMe();
  const save = useAction();
  function update(changes: { displayName: string } | { topics: string[] }) {
    save.mutate(async () => {
      await request("me", changes, "PATCH");
    });
  }
  function toggleTopic(topic: string) {
    if (!me) return;
    update({
      topics: me.topics.includes(topic)
        ? me.topics.filter((id) => id !== topic)
        : [...me.topics, topic],
    });
  }
  function signOut() {
    save.mutate(async () => {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    });
  }
  return { me, money, save, update, toggleTopic, signOut };
}
