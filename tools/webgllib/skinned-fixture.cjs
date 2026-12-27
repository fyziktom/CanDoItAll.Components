module.exports = function skinnedFixture(bytes) {
    const end = 20 + bytes.readUInt32LE(12);
    const json = JSON.parse(bytes.subarray(20, end));
    const original = bytes.subarray(end + 8);
    const vertices = json.accessors[0].count;
    const joints = Buffer.alloc(vertices * 4);
    const weights = Buffer.alloc(vertices * 16);
    for (let i = 0; i < vertices; i++) {
        weights.writeFloatLE(1, 16 * i);
    }
    const addAttribute = (byteOffset, byteLength, componentType) => {
        const bufferView = json.bufferViews.push({ buffer: 0, byteOffset, byteLength, target: 34962 }) - 1;
        return json.accessors.push({ bufferView, componentType, count: vertices, type: "VEC4" }) - 1;
    };
    const primitive = structuredClone(json.meshes[1].primitives[0]);
    primitive.attributes.JOINTS_0 = addAttribute(original.length, joints.length, 5121);
    primitive.attributes.WEIGHTS_0 = addAttribute(original.length + joints.length, weights.length, 5126);
    json.nodes[3].mesh = json.meshes.push({ primitives: [primitive, primitive] }) - 1;
    json.nodes[3].skin = 0;
    const bone = json.nodes.push({}) - 1;
    json.nodes[0].children.push(bone);
    json.skins = [{ joints: [bone] }];
    json.animations[0].channels[0].target.node = bone;
    const bin = Buffer.concat([original, joints, weights]);
    json.buffers[0].byteLength = bin.length;
    const text = Buffer.from(JSON.stringify(json));
    const padded = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]);
    const glb = Buffer.concat([bytes.subarray(0, 20), padded, bytes.subarray(end, end + 8), bin]);
    glb.writeUInt32LE(glb.length, 8);
    glb.writeUInt32LE(padded.length, 12);
    glb.writeUInt32LE(bin.length, 20 + padded.length);
    return glb;
};
