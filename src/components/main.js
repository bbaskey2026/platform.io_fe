let colors = ["red", "green", "blue"];
const n=colors.length;
for (let i = 0; i < 10; i++) {
  console.log(colors[i % n]);
}
// Output cycles: red, green, blue, red, gre
const etherum=window.ethereum;
console.log(etherum);