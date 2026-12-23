interface SportsbookFrameProps {
  url: string;
  onError?: () => void;
}

export default function SportsbookFrame({ url }: SportsbookFrameProps) {
  return (
    <iframe
      src={url}
      style={{flex: 1, width: "100%", height: "100%", border: "none", backgroundColor: "#05070b"}}
      title="Sportsbook"
    />
  );
}

export { SportsbookFrame };
