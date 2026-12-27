using System.Globalization;
using System.Xml;
using static CanDoItAll.Components.WebGlLib.WebGlBindingValidation;

namespace CanDoItAll.Components.WebGlLib;

internal static class WebGlSurfaceSvg {
    private const string SvgNamespace = "http://www.w3.org/2000/svg";

    internal static void Validate(string svg) {
        Require(svg.Length is > 0 and <= 16_384 && !svg.Contains('&'));
        var settings = new XmlReaderSettings {
            DtdProcessing = DtdProcessing.Prohibit,
            XmlResolver = null,
            MaxCharactersInDocument = 16_384,
            IgnoreWhitespace = true
        };
        try {
            using var input = new StringReader(svg);
            using var reader = XmlReader.Create(input, settings);
            int shapes = 0;
            while (reader.Read()) {
                if (reader.NodeType == XmlNodeType.EndElement) {
                    continue;
                }

                Require(reader.NodeType == XmlNodeType.Element && reader.NamespaceURI == SvgNamespace);
                var tag = reader.Name;
                Require(reader.Depth switch {
                    0 => tag == "svg",
                    1 => (tag is "rect" or "circle" or "ellipse") && ++shapes <= 128,
                    _ => false
                });
                while (reader.MoveToNextAttribute()) {
                    ValidateAttribute(tag, reader.Name, reader.Value);
                }
                reader.MoveToElement();
            }
            Require(shapes > 0);
        } catch (XmlException) {
            throw new ArgumentException("Invalid static SVG.", nameof(svg));
        }
    }

    private static void ValidateAttribute(string tag, string name, string value) {
        switch (name) {
            case "xmlns":
                Require(tag == "svg" && value == SvgNamespace);
                break;
            case "viewBox":
                var parts = value.Split([' ', ',', '\t', '\n', '\r'], StringSplitOptions.RemoveEmptyEntries);
                Require(tag == "svg" && parts.Length == 4 && parts.All(v => IsNumber(v)));
                Require(IsNumber(parts[2], double.Epsilon) && IsNumber(parts[3], double.Epsilon));
                break;
            case "fill":
                Require(value.Length is > 0 and <= 24 && (value.All(char.IsAsciiLetter) ||
                    (value.Length is 4 or 5 or 7 or 9 && value[0] == '#' && value.AsSpan(1).IndexOfAnyExcept(
                        "0123456789ABCDEFabcdef".AsSpan()) < 0)));
                break;
            case "opacity" or "fill-opacity":
                Require(IsNumber(value, 0, 1));
                break;
            case "width" or "height" or "rx" or "ry" or "r":
                Require(IsNumber(value, 0));
                break;
            case "x" or "y" or "cx" or "cy":
                Require(IsNumber(value));
                break;
            default:
                throw new ArgumentException("Unsupported static SVG attribute.");
        }
    }

    private static bool IsNumber(string text, double min = -100_000, double max = 100_000)
        => double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out double number) &&
            number >= min && number <= max;
}
