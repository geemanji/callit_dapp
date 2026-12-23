import type { Ref } from "react";
import { useState } from "react";
import {
  Platform,
  Pressable,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
} from "react-native";
import { SymbolView } from "expo-symbols";

import { cn } from "@/lib/utils";

interface InputProps extends TextInputProps {
  className?: string;
  ref?: Ref<TextInputInstance>;
  /** HTML name attribute for browser autofill on web. */
  name?: string;
}

export function Input({ className, ref, ...props }: InputProps) {
  return (
    <TextInput
      ref={ref}
      className={cn(
        "min-h-[44px] rounded-control bg-input px-4 py-3 text-base text-foreground placeholder:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function PasswordInput({ className, ref, style, ...props }: InputProps) {
  const [showPassword, setShowPassword] = useState(false);
  return (
    <View style={{ position: "relative" }}>
      <Input
        ref={ref}
        secureTextEntry={!showPassword}
        className={cn("pr-12", className)}
        style={style}
        {...props}
      />
      <Pressable
        onPress={() => setShowPassword((v) => !v)}
        style={{ position: "absolute", right: 12, top: 0, bottom: 0, justifyContent: "center" }}
        accessibilityLabel={showPassword ? "Hide password" : "Show password"}
        accessibilityRole="button"
      >
        {Platform.OS === "web" ? (
          <Text style={{ fontSize: 18 }}>{showPassword ? "🙈" : "👁"}</Text>
        ) : (
          <SymbolView name={showPassword ? "eye.slash" : "eye"} size={20} tintColor="#9aa3ad" />
        )}
      </Pressable>
    </View>
  );
}
