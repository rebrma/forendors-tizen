namespace TizenSetupKit;

internal sealed record BrandColors(Color Fill, Color FillText, Color Hover, Color AccentText)
{
    internal static BrandColors For(Color color, Color surface)
    {
        Color ink = Contrast(Color.White, color) >= Contrast(Color.Black, color) ? Color.White : Color.Black;
        // Change the hover fill away from its text to preserve contrast.
        Color hover = Blend(color, ink == Color.White ? Color.Black : Color.White, .12);
        Color target = Contrast(Color.White, surface) >= Contrast(Color.Black, surface) ? Color.White : Color.Black;
        Color accentText = color;
        for (int step = 1; step <= 20 && Contrast(accentText, surface) < 4.5; step++)
            accentText = Blend(color, target, step / 20.0);
        return new(color, ink, hover, accentText);
    }

    private static Color Blend(Color from, Color to, double amount) => Color.FromArgb(
        (int)Math.Round(from.R + (to.R - from.R) * amount),
        (int)Math.Round(from.G + (to.G - from.G) * amount),
        (int)Math.Round(from.B + (to.B - from.B) * amount));

    internal static double Contrast(Color a, Color b)
    {
        static double Linear(byte value)
        {
            double c = value / 255.0;
            return c <= .04045 ? c / 12.92 : Math.Pow((c + .055) / 1.055, 2.4);
        }
        static double Luminance(Color color) => .2126 * Linear(color.R) + .7152 * Linear(color.G) + .0722 * Linear(color.B);
        double x = Luminance(a), y = Luminance(b);
        return (Math.Max(x, y) + .05) / (Math.Min(x, y) + .05);
    }
}
