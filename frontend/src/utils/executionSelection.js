export const executionModels = Object.freeze({
  scripted: "scripted-soc-v2",
  gemini: "gemini-3.5-flash-lite",
  openai: "gpt-5-mini",
});
export const EXECUTION_STORAGE_KEY = "poisontrace.synthetic.execution";

export function resolveExecution(
  selection,
  configurations,
  credentials,
  required,
) {
  const configuration = configurations.find(
    (c) => `config:${c.id}` === selection,
  );
  const directCredential = credentials.find(
    (c) => `credential:${c.credential_id}` === selection,
  );
  const selectedProvider = configuration?.model ?? directCredential?.provider;
  const provider =
    required?.provider ||
    (selection === "scripted" ? "scripted" : selectedProvider);
  const credential = directCredential ?? credentials.find(
    (c) => c.credential_id === configuration?.credentialId && c.provider === provider,
  );
  const model = required?.model || (credential?.kind === "chatgpt-plan" ? "gpt-6.1-terra" : executionModels[provider]);
  if (provider === "scripted")
    return {
      provider,
      model,
      credentialId: undefined,
      configuration: undefined,
      valid: true,
    };
  const valid =
    ["gemini", "openai"].includes(provider) &&
    selectedProvider === provider &&
    Boolean(credential);
  return {
    provider,
    model,
    configuration,
    credentialId: valid ? credential.credential_id : undefined,
    valid,
  };
}
