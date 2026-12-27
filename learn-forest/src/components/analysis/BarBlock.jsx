import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// 單一系列長條圖：一個顏色、細格線、滑過顯示數值
export default function BarBlock({ data, x, y, unit = '題', height = 220, layout = 'horizontal' }) {
  const vertical = layout === 'vertical'
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={layout} margin={{ top: 8, right: 12, left: vertical ? 8 : -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={vertical} horizontal={!vertical} />
        {vertical ? <><XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} /><YAxis type="category" dataKey={x} width={84} tick={{ fontSize: 12 }} /></>
          : <><XAxis dataKey={x} tick={{ fontSize: 12 }} /><YAxis allowDecimals={false} tick={{ fontSize: 12 }} /></>}
        <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} formatter={v => [`${v} ${unit}`, '']} separator="" contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))' }} />
        <Bar dataKey={y} fill="hsl(var(--primary))" radius={vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  )
}
