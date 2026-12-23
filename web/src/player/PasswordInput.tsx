import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";

export function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <input
        name="password"
        {...props}
        type={visible ? "text" : "password"}
        style={{ paddingRight: 52 }}
      />
      <button
        type="button"
        aria-label={visible ? "Hide password" : "Show password"}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setVisible((value) => !value)}
        className="password-toggle absolute inset-y-0 right-0 grid w-12 place-items-center rounded-lg bg-transparent text-[#9aa3ad] hover:text-white focus-visible:outline-2 focus-visible:outline-[#eef20a]"
      >
        <Icon size={20} aria-hidden />
      </button>
    </div>
  );
}
