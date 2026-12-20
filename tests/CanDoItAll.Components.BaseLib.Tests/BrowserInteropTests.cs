using Microsoft.JSInterop;

namespace CanDoItAll.Components.BaseLib.Tests;

public sealed class BrowserInteropTests {
    [Fact]
    public async Task Disconnected_module_preserves_the_failure_without_recording_arguments() {
        var failure = new JSDisconnectedException("disconnected");
        IJSObjectReference module = new FailedBrowser(failure);
        var actual = await Assert.ThrowsAsync<JSDisconnectedException>(() =>
            BrowserInterop.InvokeVoidAsync(module, "update", "private data").AsTask());

        Assert.Same(failure, actual);
        Assert.Equal("update", actual.Data["CanDoItAll.BrowserOperation"]);
        Assert.Single(actual.Data);
    }

    [Fact]
    public async Task Canceled_runtime_call_preserves_its_token_and_operation() {
        using var source = new CancellationTokenSource();
        source.Cancel();
        IJSRuntime runtime = new FailedBrowser(null);
        var actual = await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            BrowserInterop.InvokeAsync<bool>(runtime, "read", source.Token).AsTask());

        Assert.Equal(source.Token, actual.CancellationToken);
        Assert.Equal("read", actual.Data["CanDoItAll.BrowserOperation"]);
    }

    private sealed class FailedBrowser(Exception? failure) : IJSRuntime, IJSObjectReference {
        public ValueTask<TResult> InvokeAsync<TResult>(string identifier, object?[]? args)
            => ValueTask.FromException<TResult>(failure!);

        public ValueTask<TResult> InvokeAsync<TResult>(string identifier, CancellationToken cancellationToken, object?[]? args) {
            cancellationToken.ThrowIfCancellationRequested();
            throw new InvalidOperationException("Expected cancellation.");
        }

        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }
}
