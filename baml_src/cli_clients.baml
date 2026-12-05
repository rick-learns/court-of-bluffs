// These clients make one text-only turn using an already authenticated local CLI.
class CodexCliClient {
    model: string,
    timeoutMs: int,
}

class AgyCliClient {
    model: string,
    timeoutMs: int,
}

implement ai.Client for CodexCliClient {
    function requested_model(self) -> string {
        self.model
    }
    function provider(self) -> string {
        "openai"
    }
    function render(self, input: ai.ModelTurnInput) -> baml.http.Request
        throws ai.errors.PreviewUnsupported
    {
        throw cli_preview_unsupported(self.provider());
    }
    /// baml:$trace=trace.empty_span
    function invoke(self, input: ai.ModelTurnInput) -> ai.ModelTurn {
        cli_turn("codex", self.provider(), self.model, self.timeoutMs, input)
    }
}

implement ai.Client for AgyCliClient {
    function requested_model(self) -> string {
        self.model
    }
    function provider(self) -> string {
        "google"
    }
    function render(self, input: ai.ModelTurnInput) -> baml.http.Request
        throws ai.errors.PreviewUnsupported
    {
        throw cli_preview_unsupported(self.provider());
    }
    /// baml:$trace=trace.empty_span
    function invoke(self, input: ai.ModelTurnInput) -> ai.ModelTurn {
        cli_turn("agy", self.provider(), self.model, self.timeoutMs, input)
    }
}

function cli_preview_unsupported(provider: string) -> ai.errors.PreviewUnsupported {
    ai.errors.PreviewUnsupported {
        provider: provider,
        detail: "A subscription CLI has no HTTP request preview.",
    }
}

function cli_invalid_response(provider: string, message: string) -> ai.errors.InvalidResponse {
    ai.errors.InvalidResponse {
        provider: provider,
        message: message,
        raw_body: null,
        status_code: null,
    }
}

/// baml:$trace=trace.empty_span
function cli_prompt_text(messages: ai.PromptMessage[], provider: string) -> string
    throws ai.errors.InvalidRequest
{
    let blocks: string[] = [];
    for (let message in messages) {
        let parts: string[] = [];
        for (let part in ai.wire.prompt_parts(message)) {
            match (part) {
                let text: string => parts.push(text),
                let marker: ai.CacheDelimiter => null,
                _ => throw ai.errors.InvalidRequest {
                    provider: provider,
                    status_code: null,
                    detail: "Subscription CLI clients accept only text prompts.",
                    raw_body: null,
                },
            };
        }
        blocks.push(`[${message.role}]\n${parts.join("")}`);
    }
    "Respond with the requested text only. Do not use tools or access files.\n\n"
        + blocks.join("\n\n")
}

function codex_cli_args(model: string, output_file: string) -> string[] {
    [
        "exec",
        "--ephemeral",
        "--sandbox",
        "read-only",
        "--skip-git-repo-check",
        "--ignore-user-config",
        "--ignore-rules",
        "--disable",
        "shell_tool",
        "--disable",
        "plugins",
        "--model",
        model,
        "-c",
        "approval_policy=\"never\"",
        "-c",
        "model_reasoning_effort=\"low\"",
        "--color",
        "never",
        "-o",
        output_file,
        "-",
    ]
}

function agy_cli_args(model: string, log_file: string, prompt_text: string) -> string[] {
    [
        "--model",
        model,
        "--sandbox",
        "--disable-slash-commands",
        "--output-format",
        "text",
        "--log-file",
        log_file,
        "--print",
        prompt_text,
    ]
}

/// baml:$trace=trace.empty_span
function cli_output_text(file_text: string?, stdout_text: string?) -> string? {
    let response = file_text ?? "";
    if (response.trim().length() > 0) {
        return response.trim();
    }
    let stdout = (stdout_text ?? "").trim();
    if (stdout.length() > 0) {
        stdout
    } else {
        null
    }
}

function cli_on_native_host() -> bool {
    let target = baml.sys.host_target() catch (_) {
        baml.panics.HostUnavailable => "",
        _ => "",
    };
    target.length() > 0 && !target.starts_with("wasm")
}

function cli_env_value(key: string) -> string? {
    baml.env.get(key) catch (_) {
        _ => null,
    }
}

function cli_environment() -> map<string, string?> {
    let config: map<string, string?> = {};
    for (
        let key in [
            "PATH",
            "HOME",
            "USERPROFILE",
            "CODEX_HOME",
            "XDG_CONFIG_HOME",
            "XDG_DATA_HOME",
            "XDG_CACHE_HOME",
            "TMPDIR",
            "TMP",
            "TEMP",
            "SystemRoot",
        ]
    ) {
        config.set(key, cli_env_value(key));
    }
    config
}

function cli_temp_dir() -> string throws baml.errors.Io | baml.errors.InvalidArgument {
    let temp_root = cli_env_value("TMPDIR") ?? cli_env_value("TEMP") ?? "/tmp";
    let nonce = int.random(0, int.max_value());
    let dir = `${temp_root}/court-of-bluffs-${baml.sys.pid()}-${nonce}`;
    baml.fs.mkdir(dir, baml.fs.MkdirOptions { recursive: false });
    {
        baml.fs.chmod(dir, 0o700);
    } catch (error) {
        _ => {
            cli_cleanup(dir);
            throw error;
        },
    };
    dir
}

function cli_cleanup(dir: string) -> null {
    baml.fs.remove_dir_all(dir) catch (_) {
        _ => null,
    }
}

/// baml:$trace=trace.empty_span
function cli_process_text(
    program: string,
    provider: string,
    model: string,
    timeout_ms: int,
    prompt_text: string,
    dir: string,
) -> string throws ai.errors.InvalidResponse | baml.errors.Timeout {
    let output_file = `${dir}/response.txt`;
    let args = if (program == "codex") {
        codex_cli_args(model, output_file)
    } else {
        agy_cli_args(model, `${dir}/agy.log`, prompt_text)
    };
    let stdin_text = if (program == "codex") {
        prompt_text
    } else {
        ""
    };
    let output = baml.sys.run(
        program,
        args = args,
        cwd = dir,
        env = cli_environment(),
        inherit_env = false,
        timeout = baml.time.Duration.from_milliseconds(timeout_ms),
        input = stdin_text,
        capture_output = true,
    ) catch (error) {
        baml.errors.Timeout => throw error,
        _ => throw cli_invalid_response(provider, "Could not start the subscription CLI."),
    };
    if (!output.ok()) {
        throw cli_invalid_response(
            provider,
            `Subscription CLI exited with code ${output.exit_code}.`,
        );
    }
    let file_text = if (program == "codex") {
        baml.fs.read(output_file) catch (_) {
            _ => null,
        }
    } else {
        null
    };
    let stdout_text = string.from_utf8(output.stdout) catch (_) {
        _ => null,
    };
    cli_output_text(file_text, stdout_text)
        ?? throw cli_invalid_response(provider, "The subscription CLI returned no text.")
}

/// baml:$trace=trace.empty_span
function cli_turn(
    program: string,
    provider: string,
    model: string,
    timeout_ms: int,
    input: ai.ModelTurnInput,
) -> ai.ModelTurn {
    if (!cli_on_native_host() || !input.toolbox.is_empty() || timeout_ms <= 0) {
        throw ai.errors.InvalidRequest {
            provider: provider,
            status_code: null,
            detail: "Subscription CLI calls require a native host, a positive timeout, and an empty toolbox.",
            raw_body: null,
        };
    }
    let prompt = (input.prompt)(ai.internal.build_output_format(input.output_type));
    let prompt_text = cli_prompt_text(prompt.messages(), provider);
    let dir = cli_temp_dir() catch (_) {
        _ => throw cli_invalid_response(provider, "Could not create a private CLI workspace."),
    };
    let text = cli_process_text(
        program,
        provider,
        model,
        timeout_ms,
        prompt_text,
        dir,
    ) catch (error) {
        _ => {
            cli_cleanup(dir);
            throw error;
        },
    };
    cli_cleanup(dir);
    ai.ModelTurn {
        parsed_output: null,
        content: [ai.content.Text { text: text }],
        stop_reason: ai.content.StopReason.Complete,
        resolved_model: ai.events.ModelKey {
            provider: provider,
            model: model,
        },
        requested_model: model,
        calls: [],
        child_turns: [],
        error: null,
    }
}
