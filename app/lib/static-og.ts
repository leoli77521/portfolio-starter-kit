export function staticOgPath(title = 'ToLearn Blog') {
 let a = 2166136261, b = 3335557771
 for (let i = 0; i < title.length; i++) {a = Math.imul(a ^ title.charCodeAt(i), 16777619); b = Math.imul(b ^ title.charCodeAt(i), 16777619)}
 return `/og-images/${(a >>> 0).toString(16)}-${(b >>> 0).toString(16)}.png`
}
