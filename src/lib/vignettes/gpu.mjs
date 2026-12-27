export async function pipeline(gl, vs, fs) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + source);
    gl.compileShader(s);
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(program);
  if (parallel)
    while (!gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      if (gl.isContextLost()) throw Error('Lost context');
      await new Promise((done) => setTimeout(done, 10));
    }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(
      gl.getProgramInfoLog(program) +
        ' ' +
        gl
          .getAttachedShaders(program)
          .map((s) => gl.getShaderInfoLog(s))
          .join(' '),
    );
  const u = {};
  for (
    let i = 0;
    i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    i++
  ) {
    const { name } = gl.getActiveUniform(program, i);
    u[name.replace('[0]', '')] = gl.getUniformLocation(program, name);
  }
  return { program, u, use: () => gl.useProgram(program) };
}
export function vertexArray(gl, data, layout) {
  const vao = gl.createVertexArray(),
    buffer = gl.createBuffer();
  const stride = layout.reduce((a, b) => a + b, 0);
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  let offset = 0;
  layout.forEach((n, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, offset * 4);
    offset += n;
  });
  gl.bindVertexArray(null);
  const count = data.length / stride;
  return {
    draw() {
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    },
    close() {
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
    },
  };
}
