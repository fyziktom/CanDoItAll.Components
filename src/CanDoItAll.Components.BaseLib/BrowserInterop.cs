using Microsoft.JSInterop;

namespace CanDoItAll.Components.BaseLib;

public static class BrowserInterop {
    private const string OperationKey = "CanDoItAll.BrowserOperation";

    public static ValueTask<TValue> InvokeAsync<TValue>(IJSRuntime target, string identifier, params object?[]? args)
        => InvokeCoreAsync<TValue>(target, identifier, null, args);

    public static ValueTask<TValue> InvokeAsync<TValue>(IJSRuntime target, string identifier, CancellationToken cancellationToken, params object?[]? args)
        => InvokeCoreAsync<TValue>(target, identifier, cancellationToken, args);

    private static async ValueTask<TValue> InvokeCoreAsync<TValue>(IJSRuntime target, string identifier, CancellationToken? cancellationToken, object?[]? args) {
        try {
            var invocation = cancellationToken is { } token
                ? target.InvokeAsync<TValue>(identifier, token, args)
                : target.InvokeAsync<TValue>(identifier, args);
            return await invocation;
        } catch (Exception error) when (error is JSException or JSDisconnectedException or OperationCanceledException) {
            error.Data[OperationKey] = identifier;
            throw;
        }
    }

    public static ValueTask InvokeVoidAsync(IJSRuntime target, string identifier, params object?[]? args)
        => InvokeCoreVoidAsync(target, identifier, null, args);

    public static ValueTask InvokeVoidAsync(IJSRuntime target, string identifier, CancellationToken cancellationToken, params object?[]? args)
        => InvokeCoreVoidAsync(target, identifier, cancellationToken, args);

    private static async ValueTask InvokeCoreVoidAsync(IJSRuntime target, string identifier, CancellationToken? cancellationToken, object?[]? args) {
        try {
            var invocation = cancellationToken is { } token
                ? target.InvokeVoidAsync(identifier, token, args)
                : target.InvokeVoidAsync(identifier, args);
            await invocation;
        } catch (Exception error) when (error is JSException or JSDisconnectedException or OperationCanceledException) {
            error.Data[OperationKey] = identifier;
            throw;
        }
    }

    public static ValueTask<TValue> InvokeAsync<TValue>(IJSObjectReference target, string identifier, params object?[]? args)
        => InvokeCoreAsync<TValue>(target, identifier, null, args);

    public static ValueTask<TValue> InvokeAsync<TValue>(IJSObjectReference target, string identifier, CancellationToken cancellationToken, params object?[]? args)
        => InvokeCoreAsync<TValue>(target, identifier, cancellationToken, args);

    private static async ValueTask<TValue> InvokeCoreAsync<TValue>(IJSObjectReference target, string identifier, CancellationToken? cancellationToken, object?[]? args) {
        try {
            var invocation = cancellationToken is { } token
                ? target.InvokeAsync<TValue>(identifier, token, args)
                : target.InvokeAsync<TValue>(identifier, args);
            return await invocation;
        } catch (Exception error) when (error is JSException or JSDisconnectedException or OperationCanceledException) {
            error.Data[OperationKey] = identifier;
            throw;
        }
    }

    public static ValueTask InvokeVoidAsync(IJSObjectReference target, string identifier, params object?[]? args)
        => InvokeCoreVoidAsync(target, identifier, null, args);

    public static ValueTask InvokeVoidAsync(IJSObjectReference target, string identifier, CancellationToken cancellationToken, params object?[]? args)
        => InvokeCoreVoidAsync(target, identifier, cancellationToken, args);

    private static async ValueTask InvokeCoreVoidAsync(IJSObjectReference target, string identifier, CancellationToken? cancellationToken, object?[]? args) {
        try {
            var invocation = cancellationToken is { } token
                ? target.InvokeVoidAsync(identifier, token, args)
                : target.InvokeVoidAsync(identifier, args);
            await invocation;
        } catch (Exception error) when (error is JSException or JSDisconnectedException or OperationCanceledException) {
            error.Data[OperationKey] = identifier;
            throw;
        }
    }
}
