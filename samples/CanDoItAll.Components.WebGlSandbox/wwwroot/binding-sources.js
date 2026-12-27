export async function pattern(canvas, video, alternate, stream) {
    const context = canvas.getContext("2d");
    const colors = ["#ff0000", "#00ff00", "#0000ff", "#ffffff"];
    for (let i = 0; i < 4; i++) {
        context.fillStyle = colors[alternate ? 3 - i : i];
        context.fillRect(i % 2 * 8, i >= 2 ? 8 : 0, 8, 8);
    }
    if (stream) {
        video.srcObject ??= canvas.captureStream(12);
        video.muted = true;
        await video.play();
    } else {
        stop(video);
    }
}

export function stop(video) {
    for (const track of video?.srcObject?.getTracks() ?? []) track.stop();
    if (video) video.srcObject = null;
}
