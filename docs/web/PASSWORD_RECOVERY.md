# Enable Callit password recovery

Both sign-in screens use a single-use email code. Before releasing either
app, open the hosted Supabase project's Authentication email templates and
replace the Reset Password template with the contents of
`web/supabase/templates/recovery.html`. Save it and send a test reset to
a test account. The default link-only template will not display a code.
If a custom email hook handles recovery, include the same token in its email.
Local Supabase loads the template through `web/supabase/config.toml`.

On each platform choose **Forgot password?**, request a code, and enter it
with any leading zeros. Verify that a wrong code can be corrected, mismatched
passwords are rejected and the new password works after returning to sign-in.
Use **Request a new code** if the code expires or the screen closes.
