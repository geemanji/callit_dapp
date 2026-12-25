import { useStaffMarkets } from "@/hooks/useMarkets";

import { Topic, Status } from "./ui";
import { AssetProvider } from "./assets";
import { useWallet } from "@/hooks/useWallet";

export function StaffMarkets() {
  return (
    <AssetProvider owner="staff">
      <Management />
    </AssetProvider>
  );
}
function Management() {
  const { money, selector } = useWallet();
  const { data, action, create, settle } = useStaffMarkets();
  return (
    <section className="player" style={{ padding: "0", minHeight: 0, background: "transparent" }}>
      <div className="stack">
        <h1 className="accent" style={{ fontSize: 24 }}>
          Manage markets
        </h1>
        {selector}
        <Status state={data} />
        <Status state={action} />
        {data.data?.isStaff && (
          <>
            <article>
              <h2>New prediction</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  create(e.currentTarget);
                }}
              >
                <Topic />
                <label>
                  Question
                  <input required minLength={8} maxLength={200} name="question" />
                </label>
                {[1, 2, 3, 4].map((n) => (
                  <label key={n}>
                    Option {n}
                    {n > 2 ? " (optional)" : ""}
                    <input required={n <= 2} name="option" maxLength={40} />
                  </label>
                ))}
                <label>
                  Closing time (local)
                  <input name="close" type="datetime-local" required />
                </label>
                <button disabled={action.isPending}>Create market</button>
              </form>
            </article>
            {data.data.markets
              .filter((m) => m.status === "open" || m.status === "closed")
              .map((m) => (
                <article key={m.id}>
                  <h2>{m.question}</h2>
                  <p>
                    {m.status} · {money(m.poolCents)} · {new Date(m.closesAt).toLocaleString()}
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const value = new FormData(e.currentTarget).get("result");
                      const resultIndex = value === "void" ? null : Number(value);
                      if (
                        confirm(
                          "Confirm final result for " +
                            m.question +
                            " — " +
                            (resultIndex === null
                              ? "Void and refund"
                              : m.options[resultIndex]?.label) +
                            "?",
                        )
                      )
                        settle(m.id, resultIndex);
                    }}
                  >
                    <label>
                      Result
                      <select name="result" defaultValue="" required>
                        <option disabled value="">
                          Choose an outcome
                        </option>
                        {m.options.map((o, i) => (
                          <option key={i} value={i}>
                            {o.label}
                          </option>
                        ))}
                        <option value="void">Void and refund</option>
                      </select>
                    </label>
                    <button disabled={action.isPending}>Settle market</button>
                  </form>
                </article>
              ))}
          </>
        )}
      </div>
    </section>
  );
}
