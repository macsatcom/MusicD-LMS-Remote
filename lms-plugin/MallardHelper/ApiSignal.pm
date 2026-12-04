package Plugins::MallardHelper::ApiSignal;

# THE SIGNAL PATH, CONFIRMED BY THE PHONE (item 180; SignalPath.pm says what is said):
#   POST /mallard/api/phone/path { player_id, id, form, phone: { decoder, pcm, rate, ch, header_gain_db, made, gain_db, out,
#        out_rate, out_bits } } → { format, signal, confirmed }
# [made]: the MALLARD comment of the Opus file the phone played ("f64", "" for none; absent from an older Mallard).
# The phone says what it did with track [id] in [form] ("orig", "opus", "opus128", "opus96"); the plugin reads what it made
# from the files themselves and answers the whole path. Kept per player for Now playing on the other screens (ApiZones).

use strict;
use File::Spec::Functions qw(catfile);
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Opus;
use Plugins::MallardHelper::PhoneFiles;
use Plugins::MallardHelper::SignalPath;

sub posts { ('phone/path' => \&_path) }

my $SP = 'Plugins::MallardHelper::SignalPath';
my %SERVICE = (qobuz => 'Qobuz', tidal => 'TIDAL');

sub _num { my $v = shift; defined $v && !ref $v && "$v" =~ /^\s*-?\d+(?:\.\d+)?\s*$/ ? 0 + $v : undef }
sub _str { my $v = shift; defined $v && !ref $v ? '' . $v : '' }

# The source as it is: a FLAC's own header (the library's file, or the service's track as the plugin fetched it), else what
# Lyrion's library says of it.
sub source {
	my $id = shift;
	if ($id =~ /^\d+$/) {
		my $t = eval { Slim::Schema->find('Track', $id) } or return {};
		my $s = { type => $t->content_type, rate => $t->samplerate, bits => $t->samplesize, ch => $t->channels, bitrate => $t->bitrate, read => 'lyrion' };
		my $path = !$t->remote ? eval { Slim::Utils::Misc::pathFromFileURL($t->url) } : undef;
		if ($path && ($s->{type} // '') =~ /^(?:flc|flac)$/ and my $h = $SP->can('flacInfo')->($path)) { $s = { %$s, %$h, read => 'file' } }
		return $s;
	}
	my ($svc) = $id =~ /^(qobuz|tidal)-\d+$/ or return {};
	for my $type (qw(flc mp3 mp4)) {
		my $f = Plugins::MallardHelper::PhoneFiles::srcFile($id, $type);
		next unless $f && -s $f;
		my $h = $type eq 'flc' ? $SP->can('flacInfo')->($f) : undef;
		return { type => $type, service => $SERVICE{$svc}, ($h ? (%$h, read => 'file') : ()) };
	}
	return { service => $SERVICE{$svc} };
}

sub _phone {
	my $p = shift;
	return undef unless ref $p eq 'HASH';
	my $pcm = _str($p->{pcm});
	return { decoder => substr(_str($p->{decoder}), 0, 60), pcm => ($pcm =~ /^(?:float|8|16|24|32)$/ ? $pcm : ''), rate => _num($p->{rate}),
		ch => _num($p->{ch}), headerGainDb => _num($p->{header_gain_db}), gainDb => _num($p->{gain_db}),
		made => (defined $p->{made} && !ref $p->{made} ? (_str($p->{made}) =~ /^(\w{1,16})$/ ? $1 : '') : undef),
		out => (_str($p->{out}) eq 'usb' ? 'usb' : 'android'), outRate => _num($p->{out_rate}), outBits => _num($p->{out_bits}) };
}

sub _path {
	my ($q, $done) = @_;
	my ($player, $id, $form) = (_str($q->{player_id}), _str($q->{id}), _str($q->{form}));
	return $done->(400, { error => 'id and form required' }) unless $id =~ /^(?:\d+|(?:qobuz|tidal)-\d+)$/ && $form =~ /^(?:orig|opus|opus128|opus96)$/;
	my $kbps = $form eq 'orig' ? 0 : Plugins::MallardHelper::Opus::bitrate($form eq 'opus' ? 256 : substr($form, 4));
	my $file = $kbps ? Plugins::MallardHelper::PhoneFiles::opusFile($id, $kbps) : undef;
	my $made = $file && -s $file ? $SP->can('opusMade')->($file) : undef;
	my $r = $SP->can('build')->({ form => $form, source => source($id), made => $made, phone => _phone($q->{phone}) });
	if (length $player) {
		my $was = $SP->can('seen')->($player);
		$SP->can('seen')->($player, { id => $id, form => $form, %$r });
		Slim::Utils::Log::logger('plugin.mallardhelper')->info("phone $player: track $id plays as " . $r->{signal}{lines}[0]
			. ($r->{confirmed} ? '' : ' (not confirmed by the phone)')) unless $was && $was->{id} eq $id && $was->{confirmed} == $r->{confirmed};
	}
	$done->(200, { format => $r->{format}, signal => $r->{signal}, confirmed => $r->{confirmed} ? \1 : \0 });
}

1;
