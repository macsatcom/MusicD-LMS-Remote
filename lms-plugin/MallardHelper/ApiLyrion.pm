package Plugins::MallardHelper::ApiLyrion;

# LYRION ITSELF, AS THE SERVER SPOKE OF IT (bug-list item 70, Step 5) — the server's routes about the Lyrion it talked to,
# answered from inside it:
#   GET  /mallard/api/lms/connection        { host, port, connected: true, server: serverstatus, lastError: null }
#   POST /mallard/api/lms/connection        400: there is no address to set — the plugin IS in Lyrion
#   GET  /mallard/api/lms/discover          { found: { host, port, name } } — this Lyrion
#   GET  /mallard/api/lms/outages           { outages: [], down: null, recent: [] } — nothing between them to go down
#   GET  /mallard/api/lms/settings-info     { host, port, material, scanning, settings_path } (Material's page if it is on)
#   GET  /mallard/api/lms/pref/<name>       { name, value }; POST { value } only the prefs the apps' Settings offer (index.js)
#   GET|POST /mallard/api/settings/label-folder-depth   { depth } 0-6, in the store's settings
#   GET|POST /mallard/api/settings/discogs-token, settings/fanart-key — never set: keys stay out of Lyrion (pluginstore KEEP),
#            and nothing in Mallard uses them (no label logos, owner)

use strict;
use utf8;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::JS;

my %WRITABLE = map { ($_ => 1) } qw(playtrackalbum playlistmode defeatDestructiveTouchToPlay groupdiscs variousArtistAutoIdentification
	useBandAsAlbumArtist ignoredarticles browseagelimit itemsPerPage scheduledScan autorescan rescan-scheduled-time);

sub routes {
	('lms/connection' => \&_connection, 'lms/discover' => \&_discover, 'lms/outages' => \&_outages, 'lms/settings-info' => \&_info,
		'settings/label-folder-depth' => \&_depth, 'settings/discogs-token' => \&_noKey, 'settings/fanart-key' => \&_noKey)
}
sub posts {
	('lms/connection' => \&_setConnection, 'settings/label-folder-depth' => \&_setDepth, 'settings/discogs-token' => \&_keyRefused,
		'settings/fanart-key' => \&_keyRefused)
}
sub patterns { (['GET', qr{^lms/pref/([^/]+)$}, \&_pref], ['POST', qr{^lms/pref/([^/]+)$}, \&_setPref]) }

sub _num { my $v = shift; return undef if !defined $v || ref $v || $v eq ''; $v =~ /^\s*[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?\s*$/ ? 0 + $v : undef }
sub _port { 0 + (Slim::Utils::Prefs::preferences('server')->get('httpport') || 9000) }

# The address the app reached Lyrion on (the request's Host), else Lyrion's own.
sub _host {
	my $req = $Plugins::MallardHelper::Api::REQUEST;
	my $h = $req ? ($req->header('Host') // '') : '';
	$h =~ s/:[0-9]+$// unless $h =~ /^\[.*\]$/;
	$h =~ s/^\[(.*)\]$/$1/;
	return length $h ? $h : Slim::Utils::Network::serverAddr();
}

# lib/lms.js serverStatus, from this Lyrion.
sub serverStatus {
	my $r = eval { Slim::Control::Request::executeRequest(undef, ['serverstatus', 0, 99]) };
	my $s = $r && !$r->isStatusError ? ($r->getResults || {}) : {};
	return { version => $s->{version} || undef, uuid => $s->{uuid} || undef, playerCount => _num($s->{'player count'}) || 0, lastScan => _num($s->{lastscan}),
		scanning => (defined $s->{rescan} && "$s->{rescan}" eq '1' ? \1 : \0), players => [ map { Plugins::MallardHelper::Zones::playerRecord($_) } @{ $s->{players_loop} || [] } ] };
}

sub _connection { $_[1]->(200, { host => _host(), port => _port(), connected => \1, server => serverStatus(), lastError => undef }) }
sub _setConnection { $_[1]->(400, { error => 'Mallard runs inside Lyrion here: there is no address to set' }) }
sub _discover { $_[1]->(200, { found => { host => _host(), port => _port(), name => (Slim::Utils::Prefs::preferences('server')->get('libraryname') || Slim::Utils::Network::hostName()) } }) }
sub _outages { $_[1]->(200, { outages => [], down => undef, recent => [] }) }

sub _info {
	my $material = Slim::Utils::PluginManager->isEnabled('Plugins::MaterialSkin::Plugin') ? 1 : 0;
	$_[1]->(200, { host => _host(), port => _port(), material => ($material ? \1 : \0), scanning => (Slim::Music::Import->stillScanning ? \1 : \0),
		settings_path => $material ? '/material/settings/server/basic.html' : '/settings/index.html' });
}

sub _pref {
	my ($q, $done, $name) = @_;
	Plugins::MallardHelper::Ask::ask(undef, ['pref', $name, '?'], sub {
		my ($r, $err) = @_;
		return $done->(500, { error => $err }) unless $r;
		$done->(200, { name => $name, value => (exists $r->{_p2} ? $r->{_p2} : exists $r->{$name} ? $r->{$name} : undef) });
	});
}

sub _setPref {
	my ($q, $done, $name) = @_;
	return $done->(403, { error => "That server preference isn\x{2019}t writable from here" }) unless $WRITABLE{$name};
	Plugins::MallardHelper::Ask::ask(undef, ['pref', $name, Plugins::MallardHelper::JS::str($q->{value})], sub {
		my ($r, $err) = @_;
		$r ? $done->(200, { ok => \1 }) : $done->(500, { error => $err });
	});
}

sub depth {
	my ($s) = Plugins::MallardHelper::Store::doc('settings');
	my $v = _num(ref $s eq 'HASH' ? $s->{labelFolderDepth} : undef);
	return $v ? $v : 0;   # Number(x) || 0
}
sub _depth { $_[1]->(200, { depth => 0 + depth() }) }

sub _setDepth {
	my ($q, $done) = @_;
	my $v = $q->{depth};
	my $d = defined $v && !ref $v && "$v" =~ /^\s*([+-]?[0-9]+)/ ? 0 + $1 : undef;   # parseInt
	return $done->(400, { ok => \0, error => "depth must be 0\x{2013}6" }) unless defined $d && $d >= 0 && $d <= 6;
	Plugins::MallardHelper::ApiSettings::_save({ labelFolderDepth => 0 + $d }, $done) or return;
	$done->(200, { ok => \1, saved => (depth() == $d ? \1 : \0) });
}

sub _noKey { $_[1]->(200, { set => \0, masked => '' }) }
sub _keyRefused { $_[1]->(400, { ok => \0, error => "Not kept in Lyrion: nothing in Mallard uses it, and a key there could be read by anyone on your network" }) }

1;
