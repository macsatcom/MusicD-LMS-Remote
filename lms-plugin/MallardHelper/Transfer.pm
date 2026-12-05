package Plugins::MallardHelper::Transfer;

# THE QUEUE'S HANDOVER, AS THE OWNER SETS IT (owner, 5 Dec, bug-list item 219; the routes are ApiPhoneHand.pm's):
#   out      Transfer Queue (last playing zone): leaving home, the phone takes the queue of the LAST ZONE THAT PLAYED,
#            whether or not it plays now, and holds it NOT PLAYING (it played at once before: "transferring the queue is
#            correct, but not playing"). Default on.
#   stopHome Stop Transfer Zone Playing: once the phone holds it, the zone is stopped and its queue cleared; off, the zone
#            plays on and keeps its queue. Default off: nothing at home is stopped or cleared unless asked.
#   in       Away from Home Transfer Queue: home again, the phone's list goes to the default home zone, not playing, and
#            the phone stops. Default on.
#   homeRoom the default home zone: a player id, or "" for the last zone that played.
# The last zone that played is Lyrion's own news (a new track, a resume) of any player, the group's master when it is
# synced; kept in the plugin's prefs, written only when it changes. A Mallard device at home is a zone like any other (the
# owner's FiiO R7, item 220), but never while it is away (its music then is its own), and never for the phone itself:
# leaving or coming home, a phone neither takes from nor gives to its own player.

use strict;
use Slim::Utils::Prefs;
use Plugins::MallardHelper::Settings;
use Plugins::MallardHelper::Store;

sub _prefs { preferences('plugin.mallardhelper') }

sub init { Slim::Control::Request::subscribe(\&_heard, [['playlist'], [qw(newsong pause)]]) }

# A player's news: kept as the last zone that played when it plays now.
sub _heard {
	my $req = shift;
	my $client = eval { $req->client } or return;
	my $m = eval { $client->master } || $client;
	return unless (eval { Slim::Player::Source::playmode($m) } // '') eq 'play';
	played(eval { $m->id });
}

# [id] played: kept, unless it is a phone's player while that phone is away.
sub played {
	my $id = shift;
	return unless defined $id && length $id;
	return if $id =~ /^02:6d:/i && Plugins::MallardHelper::Phones::away($id);
	my $p = _prefs();
	$p->set('lastZone', $id) unless ($p->get('lastZone') // '') eq $id;
}

sub lastZone { my $id = _prefs()->get('lastZone'); defined $id && !ref $id ? "$id" : '' }

sub _client { my $id = shift // ''; length $id ? Slim::Player::Client::getClient($id) : undef }

# The switches as stored, each with its default.
sub settings {
	my ($d) = Plugins::MallardHelper::Store::doc('settings');
	my $t = ref $d eq 'HASH' && ref $d->{transfer} eq 'HASH' ? $d->{transfer} : {};
	my $flag = sub { my ($v, $def) = @_; Plugins::MallardHelper::Settings::_isTrue($v) ? 1 : Plugins::MallardHelper::Settings::_isFalse($v) ? 0 : $def };
	my $room = defined $t->{homeRoom} && !ref $t->{homeRoom} ? "$t->{homeRoom}" : '';
	return { out => $flag->($t->{out}, 1), stopHome => $flag->($t->{stopHome}, 0), in => $flag->($t->{in}, 1), homeRoom => $room };
}

# A zone for the phone whose player is [self]: any but that one.
sub _other { my ($id, $self) = @_; return defined $id && length $id && $id ne ($self // '') ? _client($id) : undef }

# The zone leaving home takes from: the last that played, else the one the phone asked for ([asked]); never [self].
sub fromZone { my ($asked, $self) = @_; return _other(lastZone(), $self) || _other($asked, $self) }

# The zone coming home gives to: the default home zone, else the last that played, else [asked]; never [self].
sub homeZone {
	my ($asked, $self) = @_;
	my $s = settings();
	return _other($s->{homeRoom}, $self) || _other(lastZone(), $self) || _other($asked, $self);
}

# GET settings/transfer: the switches as JSON, and the last zone that played.
sub answer {
	my $s = settings();
	return { (map { ($_ => ($s->{$_} ? \1 : \0)) } qw(out stopHome in)), homeRoom => $s->{homeRoom}, lastZone => lastZone() };
}

# POST settings/transfer { out?, stopHome?, in?, homeRoom? }: [save] stores the patch (ApiSettings::_save).
sub change {
	my ($q, $done, $save) = @_;
	my $t = { %{ settings() } };
	my $any = 0;
	for my $k (qw(out stopHome in)) {
		next unless exists $q->{$k} && defined $q->{$k};
		return $done->(400, { error => "$k must be true or false" }) unless Plugins::MallardHelper::Settings::isBool($q->{$k});
		$t->{$k} = $q->{$k} ? 1 : 0; $any = 1;
	}
	if (exists $q->{homeRoom}) {
		my $r = $q->{homeRoom} // '';
		return $done->(400, { error => 'homeRoom must be a player id or ""' }) if ref $r || length $r > 64;
		$t->{homeRoom} = "$r"; $any = 1;
	}
	return $done->(400, { error => 'nothing to change' }) unless $any;
	$save->({ transfer => { (map { ($_ => ($t->{$_} ? \1 : \0)) } qw(out stopHome in)), homeRoom => $t->{homeRoom} } }, $done) or return;
	$done->(200, { ok => \1, %{ answer() } });
}

1;
